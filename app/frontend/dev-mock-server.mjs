import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");
const DATA_DIR = process.env.MILLENNIUM_DATA_DIR
  ? path.resolve(process.env.MILLENNIUM_DATA_DIR)
  : path.join(ROOT, "mocks");

const PORT = Number(process.env.PORT || 8000);
const DEMO_USER = process.env.DEMO_USER || "demo";
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || "demo";
const DEMO_SECRET_TOKEN =
  process.env.DEMO_SECRET_TOKEN || "gosti-dev-mock-bearer-token";

const ESTADOS_VALIDOS = new Set([
  "pendiente",
  "contactado",
  "ticket_tecnico",
  "reestructuracion",
  "devolucion_voluntaria",
  "descartado",
]);

function readJson(filename) {
  const filePath = path.join(DATA_DIR, filename);
  if (!fs.existsSync(filePath)) return {};
  return JSON.parse(fs.readFileSync(filePath, "utf-8"));
}

const RESUMEN = readJson("resumen_modelo.json");
const ALERTAS_RAW = readJson("alertas_cobranza.json");
const ALERTAS = Array.isArray(ALERTAS_RAW.items) ? ALERTAS_RAW.items : [];
const SCHEMA_VERSION = ALERTAS_RAW.schema_version || RESUMEN.schema_version || "1.5";
const DATA_MODE = path.basename(DATA_DIR) === "mocks" ? "mock" : "real";
const GESTIONES_MEM = new Map();

function safeCompare(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
  });
  res.end(body);
}

function parseBool(value) {
  if (value === null || value === undefined || value === "") return undefined;
  if (value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  return undefined;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) reject(new Error("Payload too large"));
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("INVALID_JSON"));
      }
    });
    req.on("error", reject);
  });
}

function requireAuth(req, res) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    sendJson(res, 401, { code: "UNAUTHORIZED", detail: "Token Bearer requerido" });
    return false;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!safeCompare(token, DEMO_SECRET_TOKEN)) {
    sendJson(res, 401, { code: "UNAUTHORIZED", detail: "Token inválido" });
    return false;
  }
  return true;
}

function stripPrivateFields(item, includeTrayecto = false, dias = 7) {
  const { trayecto_historico, ...rest } = item;
  const base = {
    ...rest,
    gestion_humana: GESTIONES_MEM.get(item.id_contrato) || { estado: "pendiente" },
  };
  if (includeTrayecto && trayecto_historico) {
    const safeDias = Math.min(14, Math.max(1, Number(dias) || 7));
    if (trayecto_historico.disponible) {
      base.trayecto_historico = {
        ...trayecto_historico,
        dias_consultados: safeDias,
      };
    } else {
      base.trayecto_historico = { disponible: false };
    }
  }
  return base;
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
    });
    return res.end();
  }

  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  if (req.method === "GET" && pathname === "/api/v1/health") {
    return sendJson(res, 200, {
      status: "ok",
      schema_version: SCHEMA_VERSION,
      data_mode: DATA_MODE,
    });
  }

  if (req.method === "POST" && pathname === "/api/v1/auth/login") {
    try {
      const body = await readBody(req);
      const okUser = safeCompare(body.username || "", DEMO_USER);
      const okPass = safeCompare(body.password || "", DEMO_PASSWORD);
      if (!okUser || !okPass) {
        return sendJson(res, 401, {
          code: "INVALID_CREDENTIALS",
          detail: "Usuario o contraseña incorrectos",
        });
      }
      return sendJson(res, 200, {
        access_token: DEMO_SECRET_TOKEN,
        token_type: "bearer",
      });
    } catch {
      return sendJson(res, 400, {
        code: "INVALID_PARAMETER",
        detail: "Cuerpo JSON inválido",
      });
    }
  }

  if (req.method === "GET" && pathname === "/api/v1/resumen") {
    if (!requireAuth(req, res)) return;
    return sendJson(res, 200, RESUMEN);
  }

  if (req.method === "GET" && pathname === "/api/v1/alertas") {
    if (!requireAuth(req, res)) return;
    const soloTop20 = parseBool(url.searchParams.get("solo_top20"));
    const effectiveTop20 = soloTop20 === undefined ? true : soloTop20;
    const carril = url.searchParams.get("carril") || "";
    const franja = url.searchParams.get("franja") || "";
    const canal = url.searchParams.get("canal") || "";
    const alertaInvisible = parseBool(url.searchParams.get("alerta_invisible"));
    const soloProtegidos = parseBool(url.searchParams.get("solo_protegidos"));
    const motivoProteccion = url.searchParams.get("motivo_proteccion") || "";
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();

    const filtered = [];
    for (const a of ALERTAS) {
      const contacto = a.contacto_optimo || {};
      if (soloProtegidos === true) {
        if (!a.protegido) continue;
        if (motivoProteccion && a.motivo_proteccion !== motivoProteccion) continue;
      } else {
        if (effectiveTop20 && !a.en_top_20) continue;
        if (carril && a.carril_triage !== carril) continue;
        if (franja && contacto.franja_horaria !== franja) continue;
        if (canal && contacto.canal_sugerido !== canal) continue;
        if (
          alertaInvisible !== undefined &&
          a.alerta_invisible_gps !== alertaInvisible
        ) {
          continue;
        }
      }
      if (
        q &&
        !String(a.id_contrato).toLowerCase().includes(q) &&
        !String(a.codigo_unidad).toLowerCase().includes(q)
      ) {
        continue;
      }
      filtered.push(stripPrivateFields(a, false));
    }

    filtered.sort(
      (x, y) => (y.probabilidad_atraso || 0) - (x.probabilidad_atraso || 0)
    );

    return sendJson(res, 200, {
      schema_version: SCHEMA_VERSION,
      total: filtered.length,
      items: filtered,
    });
  }

  const detalleMatch = pathname.match(/^\/api\/v1\/contratos\/([^/]+)$/);
  if (req.method === "GET" && detalleMatch) {
    if (!requireAuth(req, res)) return;
    const idContrato = decodeURIComponent(detalleMatch[1]);
    const item = ALERTAS.find((a) => a.id_contrato === idContrato);
    if (!item) {
      return sendJson(res, 404, {
        code: "NOT_FOUND",
        detail: `Contrato ${idContrato} no encontrado`,
      });
    }
    const incluirTrayecto =
      parseBool(url.searchParams.get("incluir_trayecto")) === true;
    const dias = Number(url.searchParams.get("dias") || 7);
    return sendJson(res, 200, {
      schema_version: SCHEMA_VERSION,
      ...stripPrivateFields(item, incluirTrayecto, dias),
    });
  }

  const gestionMatch = pathname.match(/^\/api\/v1\/contratos\/([^/]+)\/gestion$/);
  if (req.method === "PATCH" && gestionMatch) {
    if (!requireAuth(req, res)) return;
    const idContrato = decodeURIComponent(gestionMatch[1]);
    const item = ALERTAS.find((a) => a.id_contrato === idContrato);
    if (!item) {
      return sendJson(res, 404, {
        code: "NOT_FOUND",
        detail: `Contrato ${idContrato} no encontrado`,
      });
    }
    try {
      const body = await readBody(req);
      if (!ESTADOS_VALIDOS.has(body.estado)) {
        return sendJson(res, 400, {
          code: "INVALID_PARAMETER",
          detail: `estado debe ser uno de ${Array.from(ESTADOS_VALIDOS).sort().join(", ")}`,
        });
      }
      const record = {
        estado: body.estado,
        opcion_rescate: body.opcion_rescate || null,
        nota: String(body.nota || ""),
        agente: String(body.agente || "Gestor Cobranzas"),
        updated_at: new Date().toISOString(),
      };
      GESTIONES_MEM.set(idContrato, record);
      return sendJson(res, 200, {
        schema_version: SCHEMA_VERSION,
        id_contrato: idContrato,
        ...record,
      });
    } catch {
      return sendJson(res, 400, {
        code: "INVALID_PARAMETER",
        detail: "Cuerpo JSON inválido",
      });
    }
  }

  return sendJson(res, 404, {
    code: "NOT_FOUND",
    detail: `Ruta no encontrada: ${pathname}`,
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(
    `[gosti-mock-api] listening on http://127.0.0.1:${PORT} (data=${DATA_DIR}, mode=${DATA_MODE}, user=${DEMO_USER})`
  );
});
