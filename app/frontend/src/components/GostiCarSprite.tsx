import { forwardRef } from "react";

interface GostiCarSpriteProps {
  className?: string;
}

export const GostiCarSprite = forwardRef<SVGSVGElement, GostiCarSpriteProps>(
  ({ className }, ref) => (
    <svg ref={ref} className={className} aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="-14 -2 78 35" shapeRendering="crispEdges">
      {/* Líneas de viento al avanzar */}
      <g className="car-wind-lines">
        <rect className="car-wind-1" x="2" y="4" width="7" height="1" fill="#38BDF8" fillOpacity="0.45"/>
        <rect className="car-wind-2" x="45" y="1" width="5" height="1" fill="#BAE6FD" fillOpacity="0.4"/>
      </g>

      {/* Humo pixel-art saliendo del escape trasero */}
      <g className="car-exhaust">
        <g className="car-smoke-puff car-smoke-1">
          <rect x="-4" y="23" width="3" height="2" fill="#CBD5E1" fillOpacity="0.8"/>
          <rect x="-3" y="22" width="2" height="1" fill="#BAE6FD" fillOpacity="0.65"/>
        </g>
        <g className="car-smoke-puff car-smoke-2">
          <rect x="-5" y="22" width="4" height="2" fill="#94A3B8" fillOpacity="0.72"/>
          <rect x="-4" y="21" width="2" height="2" fill="#E2E8F0" fillOpacity="0.65"/>
        </g>
        <g className="car-smoke-puff car-smoke-3">
          <rect x="-4" y="23" width="3" height="3" fill="#CBD5E1" fillOpacity="0.7"/>
          <rect x="-3" y="24" width="1" height="1" fill="#7DD3FC" fillOpacity="0.6"/>
        </g>
      </g>

      <g id="car-back">
        <rect x="14" y="10" width="9" height="1" fill="#070D18"/>
        <rect x="13" y="11" width="1" height="1" fill="#070D18"/>
        <rect x="14" y="11" width="9" height="1" fill="#1E293B"/>
        <rect x="23" y="11" width="1" height="1" fill="#070D18"/>
        <rect x="12" y="12" width="1" height="1" fill="#070D18"/>
        <rect x="13" y="12" width="1" height="1" fill="#1E293B"/>
        <rect x="14" y="12" width="9" height="1" fill="#334155"/>
        <rect x="23" y="12" width="1" height="1" fill="#1E293B"/>
        <rect x="24" y="12" width="1" height="1" fill="#070D18"/>
        <rect x="11" y="13" width="1" height="1" fill="#070D18"/>
        <rect x="12" y="13" width="1" height="1" fill="#1E293B"/>
        <rect x="13" y="13" width="11" height="1" fill="#334155"/>
        <rect x="24" y="13" width="1" height="1" fill="#1E293B"/>
        <rect x="25" y="13" width="1" height="1" fill="#070D18"/>
        <rect x="10" y="14" width="1" height="1" fill="#070D18"/>
        <rect x="11" y="14" width="1" height="1" fill="#1E293B"/>
        <rect x="12" y="14" width="13" height="1" fill="#334155"/>
        <rect x="25" y="14" width="1" height="1" fill="#1E293B"/>
        <rect x="26" y="14" width="1" height="1" fill="#070D18"/>
        <rect x="9" y="15" width="1" height="1" fill="#070D18"/>
        <rect x="10" y="15" width="1" height="1" fill="#1E293B"/>
        <rect x="11" y="15" width="15" height="1" fill="#334155"/>
        <rect x="26" y="15" width="1" height="1" fill="#1E293B"/>
        <rect x="27" y="15" width="1" height="1" fill="#070D18"/>
        <rect x="8" y="16" width="1" height="1" fill="#070D18"/>
        <rect x="9" y="16" width="1" height="1" fill="#1E293B"/>
        <rect x="10" y="16" width="17" height="1" fill="#334155"/>
        <rect x="27" y="16" width="1" height="1" fill="#1E293B"/>
        <rect x="28" y="16" width="1" height="1" fill="#070D18"/>
      </g>
      <g className="car-driver">
      <g id="gosti" transform="translate(20, 0.5) scale(0.0342)">
        <rect x="221" y="0" width="107" height="29" fill="#1751D9"/>
        <rect x="192" y="29" width="57" height="31" fill="#1751D9"/>
        <rect x="249" y="29" width="111" height="31" fill="#4191FE"/>
        <rect x="61" y="60" width="78" height="29" fill="#1751D9"/>
        <rect x="192" y="60" width="29" height="105" fill="#1751D9"/>
        <rect x="221" y="60" width="139" height="78" fill="#4191FE"/>
        <rect x="417" y="60" width="80" height="29" fill="#1751D9"/>
        <rect x="31" y="89" width="58" height="32" fill="#1751D9"/>
        <rect x="89" y="89" width="74" height="32" fill="#4191FE"/>
        <rect x="387" y="89" width="30" height="76" fill="#1751D9"/>
        <rect x="417" y="89" width="113" height="32" fill="#4191FE"/>
        <rect x="0" y="121" width="61" height="86" fill="#1751D9"/>
        <rect x="61" y="121" width="131" height="44" fill="#4191FE"/>
        <rect x="417" y="121" width="139" height="44" fill="#4191FE"/>
        <rect x="221" y="138" width="166" height="27" fill="#4191FE"/>
        <rect x="61" y="165" width="495" height="42" fill="#4191FE"/>
        <rect x="31" y="207" width="58" height="73" fill="#1751D9"/>
        <rect x="89" y="207" width="467" height="27" fill="#4191FE"/>
        <rect x="89" y="234" width="435" height="46" fill="#4191FE"/>
        <rect x="61" y="280" width="56" height="93" fill="#1751D9"/>
        <rect x="117" y="280" width="75" height="62" fill="#4191FE"/>
        <rect x="192" y="280" width="47" height="62" fill="#0D2163"/>
        <rect x="239" y="280" width="134" height="45" fill="#4191FE"/>
        <rect x="373" y="280" width="44" height="62" fill="#0D2163"/>
        <rect x="417" y="280" width="107" height="62" fill="#4191FE"/>
        <rect x="239" y="325" width="20" height="17" fill="#4191FE"/>
        <rect x="259" y="325" width="26" height="17" fill="#0D2163"/>
        <rect x="285" y="325" width="43" height="17" fill="#4191FE"/>
        <rect x="328" y="325" width="27" height="17" fill="#0D2163"/>
        <rect x="355" y="325" width="18" height="17" fill="#4191FE"/>
        <rect x="117" y="342" width="142" height="11" fill="#4191FE"/>
        <rect x="259" y="342" width="96" height="11" fill="#0D2163"/>
        <rect x="355" y="342" width="169" height="11" fill="#4191FE"/>
        <rect x="117" y="353" width="161" height="20" fill="#4191FE"/>
        <rect x="278" y="353" width="58" height="20" fill="#0D2163"/>
        <rect x="336" y="353" width="188" height="20" fill="#4191FE"/>
        <rect x="31" y="373" width="86" height="26" fill="#1751D9"/>
        <rect x="117" y="373" width="407" height="26" fill="#4191FE"/>
        <rect x="31" y="399" width="58" height="53" fill="#1751D9"/>
        <rect x="89" y="399" width="435" height="8" fill="#4191FE"/>
        <rect x="89" y="407" width="467" height="61" fill="#4191FE"/>
        <rect x="0" y="452" width="89" height="16" fill="#1751D9"/>
        <rect x="0" y="468" width="61" height="51" fill="#1751D9"/>
        <rect x="61" y="468" width="495" height="25" fill="#4191FE"/>
        <rect x="61" y="493" width="312" height="10" fill="#4191FE"/>
        <rect x="417" y="493" width="107" height="26" fill="#4191FE"/>
        <rect x="61" y="503" width="118" height="16" fill="#4191FE"/>
        <rect x="179" y="503" width="60" height="29" fill="#1751D9"/>
        <rect x="239" y="503" width="134" height="16" fill="#4191FE"/>
        <rect x="31" y="519" width="86" height="31" fill="#1751D9"/>
        <rect x="117" y="519" width="62" height="31" fill="#4191FE"/>
        <rect x="239" y="519" width="97" height="13" fill="#4191FE"/>
        <rect x="444" y="519" width="53" height="31" fill="#4191FE"/>
        <rect x="221" y="532" width="57" height="24" fill="#1751D9"/>
        <rect x="278" y="532" width="58" height="24" fill="#4191FE"/>
        <rect x="249" y="556" width="68" height="23" fill="#1751D9"/>
      </g>
      </g>
      <g id="car-front">
        <rect x="39" y="4" width="3" height="1" fill="#070D18"/>
        <rect x="38" y="5" width="1" height="1" fill="#070D18"/>
        <rect x="39" y="5" width="1" height="1" fill="#94A3B8"/>
        <rect x="40" y="5" width="2" height="1" fill="#475569"/>
        <rect x="42" y="5" width="1" height="1" fill="#070D18"/>
        <rect x="38" y="6" width="1" height="1" fill="#070D18"/>
        <rect x="39" y="6" width="1" height="1" fill="#94A3B8"/>
        <rect x="40" y="6" width="1" height="1" fill="#7DD3FC"/>
        <rect x="41" y="6" width="2" height="1" fill="#475569"/>
        <rect x="43" y="6" width="1" height="1" fill="#070D18"/>
        <rect x="39" y="7" width="1" height="1" fill="#070D18"/>
        <rect x="40" y="7" width="1" height="1" fill="#94A3B8"/>
        <rect x="41" y="7" width="1" height="1" fill="#7DD3FC"/>
        <rect x="42" y="7" width="2" height="1" fill="#475569"/>
        <rect x="44" y="7" width="1" height="1" fill="#070D18"/>
        <rect x="39" y="8" width="1" height="1" fill="#070D18"/>
        <rect x="40" y="8" width="1" height="1" fill="#94A3B8"/>
        <rect x="41" y="8" width="1" height="1" fill="#7DD3FC"/>
        <rect x="42" y="8" width="3" height="1" fill="#475569"/>
        <rect x="45" y="8" width="1" height="1" fill="#070D18"/>
        <rect x="40" y="9" width="1" height="1" fill="#070D18"/>
        <rect x="41" y="9" width="1" height="1" fill="#94A3B8"/>
        <rect x="42" y="9" width="1" height="1" fill="#7DD3FC"/>
        <rect x="43" y="9" width="3" height="1" fill="#475569"/>
        <rect x="46" y="9" width="1" height="1" fill="#070D18"/>
        <rect x="40" y="10" width="1" height="1" fill="#070D18"/>
        <rect x="41" y="10" width="1" height="1" fill="#94A3B8"/>
        <rect x="42" y="10" width="5" height="1" fill="#475569"/>
        <rect x="47" y="10" width="6" height="1" fill="#070D18"/>
        <rect x="41" y="11" width="1" height="1" fill="#070D18"/>
        <rect x="42" y="11" width="1" height="1" fill="#94A3B8"/>
        <rect x="43" y="11" width="4" height="1" fill="#475569"/>
        <rect x="47" y="11" width="6" height="1" fill="#94A3B8"/>
        <rect x="53" y="11" width="1" height="1" fill="#070D18"/>
        <rect x="41" y="12" width="1" height="1" fill="#070D18"/>
        <rect x="42" y="12" width="11" height="1" fill="#475569"/>
        <rect x="53" y="12" width="2" height="1" fill="#94A3B8"/>
        <rect x="55" y="12" width="1" height="1" fill="#070D18"/>
        <rect x="40" y="13" width="1" height="1" fill="#070D18"/>
        <rect x="41" y="13" width="14" height="1" fill="#475569"/>
        <rect x="55" y="13" width="1" height="1" fill="#94A3B8"/>
        <rect x="56" y="13" width="1" height="1" fill="#070D18"/>
        <rect x="39" y="14" width="1" height="1" fill="#070D18"/>
        <rect x="40" y="14" width="1" height="1" fill="#94A3B8"/>
        <rect x="41" y="14" width="15" height="1" fill="#475569"/>
        <rect x="56" y="14" width="1" height="1" fill="#94A3B8"/>
        <rect x="57" y="14" width="1" height="1" fill="#070D18"/>
        <rect x="4" y="15" width="3" height="1" fill="#070D18"/>
        <rect x="9" y="15" width="17" height="1" fill="#070D18"/>
        <rect x="38" y="15" width="1" height="1" fill="#070D18"/>
        <rect x="39" y="15" width="1" height="1" fill="#94A3B8"/>
        <rect x="40" y="15" width="17" height="1" fill="#475569"/>
        <rect x="57" y="15" width="1" height="1" fill="#94A3B8"/>
        <rect x="58" y="15" width="1" height="1" fill="#070D18"/>
        <rect x="3" y="16" width="1" height="1" fill="#070D18"/>
        <rect x="4" y="16" width="3" height="1" fill="#334155"/>
        <rect x="7" y="16" width="2" height="1" fill="#070D18"/>
        <rect x="9" y="16" width="17" height="1" fill="#334155"/>
        <rect x="26" y="16" width="12" height="1" fill="#070D18"/>
        <rect x="38" y="16" width="21" height="1" fill="#475569"/>
        <rect x="59" y="16" width="1" height="1" fill="#070D18"/>
        <rect x="3" y="17" width="1" height="1" fill="#070D18"/>
        <rect x="4" y="17" width="1" height="1" fill="#334155"/>
        <rect x="5" y="17" width="20" height="1" fill="#475569"/>
        <rect x="25" y="17" width="1" height="1" fill="#070D18"/>
        <rect x="26" y="17" width="12" height="1" fill="#334155"/>
        <rect x="38" y="17" width="1" height="1" fill="#070D18"/>
        <rect x="39" y="17" width="21" height="1" fill="#475569"/>
        <rect x="60" y="17" width="1" height="1" fill="#070D18"/>
        <rect x="2" y="18" width="1" height="1" fill="#070D18"/>
        <rect x="3" y="18" width="1" height="1" fill="#334155"/>
        <rect x="4" y="18" width="21" height="1" fill="#475569"/>
        <rect x="25" y="18" width="1" height="1" fill="#070D18"/>
        <rect x="26" y="18" width="1" height="1" fill="#334155"/>
        <rect x="27" y="18" width="10" height="1" fill="#475569"/>
        <rect x="37" y="18" width="1" height="1" fill="#334155"/>
        <rect x="38" y="18" width="1" height="1" fill="#070D18"/>
        <rect x="39" y="18" width="14" height="1" fill="#475569"/>
        <rect x="53" y="18" width="2" height="1" fill="#070D18"/>
        <rect x="55" y="18" width="2" height="1" fill="#F5DE62"/>
        <rect x="57" y="18" width="2" height="1" fill="#070D18"/>
        <rect x="59" y="18" width="2" height="1" fill="#475569"/>
        <rect x="61" y="18" width="1" height="1" fill="#070D18"/>
        <rect x="2" y="19" width="1" height="1" fill="#070D18"/>
        <rect x="3" y="19" width="1" height="1" fill="#334155"/>
        <rect x="4" y="19" width="21" height="1" fill="#475569"/>
        <rect x="25" y="19" width="1" height="1" fill="#070D18"/>
        <rect x="26" y="19" width="1" height="1" fill="#334155"/>
        <rect x="27" y="19" width="10" height="1" fill="#475569"/>
        <rect x="37" y="19" width="1" height="1" fill="#334155"/>
        <rect x="38" y="19" width="1" height="1" fill="#070D18"/>
        <rect x="39" y="19" width="13" height="1" fill="#475569"/>
        <rect x="52" y="19" width="1" height="1" fill="#070D18"/>
        <rect x="53" y="19" width="1" height="1" fill="#F5DE62"/>
        <rect x="54" y="19" width="4" height="1" fill="#FFFFFF"/>
        <rect x="58" y="19" width="1" height="1" fill="#F5DE62"/>
        <rect x="59" y="19" width="1" height="1" fill="#070D18"/>
        <rect x="60" y="19" width="1" height="1" fill="#475569"/>
        <rect x="61" y="19" width="1" height="1" fill="#070D18"/>
        <rect x="1" y="20" width="1" height="1" fill="#070D18"/>
        <rect x="2" y="20" width="1" height="1" fill="#334155"/>
        <rect x="3" y="20" width="22" height="1" fill="#475569"/>
        <rect x="25" y="20" width="1" height="1" fill="#070D18"/>
        <rect x="26" y="20" width="1" height="1" fill="#334155"/>
        <rect x="27" y="20" width="1" height="1" fill="#475569"/>
        <rect x="28" y="20" width="2" height="1" fill="#070D18"/>
        <rect x="30" y="20" width="7" height="1" fill="#475569"/>
        <rect x="37" y="20" width="1" height="1" fill="#334155"/>
        <rect x="38" y="20" width="1" height="1" fill="#070D18"/>
        <rect x="39" y="20" width="13" height="1" fill="#475569"/>
        <rect x="52" y="20" width="1" height="1" fill="#070D18"/>
        <rect x="53" y="20" width="1" height="1" fill="#F5DE62"/>
        <rect x="54" y="20" width="4" height="1" fill="#FFFFFF"/>
        <rect x="58" y="20" width="1" height="1" fill="#F5DE62"/>
        <rect x="59" y="20" width="1" height="1" fill="#070D18"/>
        <rect x="60" y="20" width="1" height="1" fill="#475569"/>
        <rect x="61" y="20" width="1" height="1" fill="#070D18"/>
        <rect x="1" y="21" width="1" height="1" fill="#070D18"/>
        <rect x="2" y="21" width="1" height="1" fill="#334155"/>
        <rect x="3" y="21" width="22" height="1" fill="#475569"/>
        <rect x="25" y="21" width="1" height="1" fill="#070D18"/>
        <rect x="26" y="21" width="1" height="1" fill="#334155"/>
        <rect x="27" y="21" width="10" height="1" fill="#475569"/>
        <rect x="37" y="21" width="1" height="1" fill="#334155"/>
        <rect x="38" y="21" width="1" height="1" fill="#070D18"/>
        <rect x="39" y="21" width="13" height="1" fill="#475569"/>
        <rect x="52" y="21" width="2" height="1" fill="#070D18"/>
        <rect x="54" y="21" width="4" height="1" fill="#F5DE62"/>
        <rect x="58" y="21" width="2" height="1" fill="#070D18"/>
        <rect x="60" y="21" width="1" height="1" fill="#475569"/>
        <rect x="61" y="21" width="1" height="1" fill="#070D18"/>
        <rect x="1" y="22" width="1" height="1" fill="#070D18"/>
        <rect x="2" y="22" width="1" height="1" fill="#334155"/>
        <rect x="3" y="22" width="5" height="1" fill="#475569"/>
        <rect x="8" y="22" width="7" height="1" fill="#070D18"/>
        <rect x="15" y="22" width="10" height="1" fill="#475569"/>
        <rect x="25" y="22" width="1" height="1" fill="#070D18"/>
        <rect x="26" y="22" width="1" height="1" fill="#334155"/>
        <rect x="27" y="22" width="10" height="1" fill="#475569"/>
        <rect x="37" y="22" width="1" height="1" fill="#334155"/>
        <rect x="38" y="22" width="1" height="1" fill="#070D18"/>
        <rect x="39" y="22" width="4" height="1" fill="#475569"/>
        <rect x="43" y="22" width="1" height="1" fill="#475569"/>
        <rect x="44" y="22" width="7" height="1" fill="#070D18"/>
        <rect x="51" y="22" width="10" height="1" fill="#475569"/>
        <rect x="61" y="22" width="1" height="1" fill="#070D18"/>
        <rect x="1" y="23" width="1" height="1" fill="#070D18"/>
        <rect x="2" y="23" width="1" height="1" fill="#334155"/>
        <rect x="3" y="23" width="4" height="1" fill="#475569"/>
        <rect x="7" y="23" width="1" height="1" fill="#070D18"/>
        <rect x="8" y="23" width="7" height="1" fill="#1E293B"/>
        <rect x="15" y="23" width="1" height="1" fill="#070D18"/>
        <rect x="16" y="23" width="9" height="1" fill="#334155"/>
        <rect x="25" y="23" width="1" height="1" fill="#070D18"/>
        <rect x="26" y="23" width="1" height="1" fill="#334155"/>
        <rect x="27" y="23" width="10" height="1" fill="#475569"/>
        <rect x="37" y="23" width="1" height="1" fill="#334155"/>
        <rect x="38" y="23" width="1" height="1" fill="#070D18"/>
        <rect x="39" y="23" width="3" height="1" fill="#475569"/>
        <rect x="42" y="23" width="1" height="1" fill="#475569"/>
        <rect x="43" y="23" width="1" height="1" fill="#070D18"/>
        <rect x="44" y="23" width="7" height="1" fill="#1E293B"/>
        <rect x="51" y="23" width="1" height="1" fill="#070D18"/>
        <rect x="52" y="23" width="8" height="1" fill="#475569"/>
        <rect x="60" y="23" width="1" height="1" fill="#070D18"/>
        <rect x="1" y="24" width="1" height="1" fill="#070D18"/>
        <rect x="2" y="24" width="1" height="1" fill="#334155"/>
        <rect x="3" y="24" width="3" height="1" fill="#475569"/>
        <rect x="6" y="24" width="1" height="1" fill="#070D18"/>
        <rect x="7" y="24" width="2" height="1" fill="#1E293B"/>
        <rect x="9" y="24" width="5" height="1" fill="#0F172A"/>
        <rect x="14" y="24" width="2" height="1" fill="#1E293B"/>
        <rect x="16" y="24" width="1" height="1" fill="#070D18"/>
        <rect x="17" y="24" width="8" height="1" fill="#334155"/>
        <rect x="25" y="24" width="1" height="1" fill="#070D18"/>
        <rect x="26" y="24" width="1" height="1" fill="#334155"/>
        <rect x="27" y="24" width="10" height="1" fill="#475569"/>
        <rect x="37" y="24" width="1" height="1" fill="#334155"/>
        <rect x="38" y="24" width="1" height="1" fill="#070D18"/>
        <rect x="39" y="24" width="2" height="1" fill="#475569"/>
        <rect x="41" y="24" width="1" height="1" fill="#475569"/>
        <rect x="42" y="24" width="1" height="1" fill="#070D18"/>
        <rect x="43" y="24" width="2" height="1" fill="#1E293B"/>
        <rect x="45" y="24" width="5" height="1" fill="#0F172A"/>
        <rect x="50" y="24" width="2" height="1" fill="#1E293B"/>
        <rect x="52" y="24" width="1" height="1" fill="#070D18"/>
        <rect x="53" y="24" width="7" height="1" fill="#475569"/>
        <rect x="60" y="24" width="1" height="1" fill="#070D18"/>
        <rect x="1" y="25" width="1" height="1" fill="#070D18"/>
        <rect x="2" y="25" width="1" height="1" fill="#334155"/>
        <rect x="3" y="25" width="3" height="1" fill="#475569"/>
        <rect x="6" y="25" width="1" height="1" fill="#070D18"/>
        <rect x="7" y="25" width="1" height="1" fill="#1E293B"/>
        <rect x="8" y="25" width="2" height="1" fill="#0F172A"/>
        <rect x="10" y="25" width="3" height="1" fill="#070D18"/>
        <rect x="13" y="25" width="2" height="1" fill="#0F172A"/>
        <rect x="15" y="25" width="1" height="1" fill="#1E293B"/>
        <rect x="16" y="25" width="1" height="1" fill="#070D18"/>
        <rect x="17" y="25" width="8" height="1" fill="#334155"/>
        <rect x="25" y="25" width="13" height="1" fill="#070D18"/>
        <rect x="38" y="25" width="3" height="1" fill="#475569"/>
        <rect x="41" y="25" width="1" height="1" fill="#475569"/>
        <rect x="42" y="25" width="1" height="1" fill="#070D18"/>
        <rect x="43" y="25" width="1" height="1" fill="#1E293B"/>
        <rect x="44" y="25" width="2" height="1" fill="#0F172A"/>
        <rect x="46" y="25" width="3" height="1" fill="#070D18"/>
        <rect x="49" y="25" width="2" height="1" fill="#0F172A"/>
        <rect x="51" y="25" width="1" height="1" fill="#1E293B"/>
        <rect x="52" y="25" width="1" height="1" fill="#070D18"/>
        <rect x="53" y="25" width="6" height="1" fill="#475569"/>
        <rect x="59" y="25" width="1" height="1" fill="#070D18"/>
        <rect x="2" y="26" width="1" height="1" fill="#070D18"/>
        <rect x="3" y="26" width="2" height="1" fill="#334155"/>
        <rect x="5" y="26" width="1" height="1" fill="#070D18"/>
        <rect x="6" y="26" width="1" height="1" fill="#1E293B"/>
        <rect x="7" y="26" width="2" height="1" fill="#0F172A"/>
        <rect x="9" y="26" width="1" height="1" fill="#070D18"/>
        <rect x="10" y="26" width="1" height="1" fill="#94A3B8"/>
        <rect x="11" y="26" width="1" height="1" fill="#CBD5E1"/>
        <rect x="12" y="26" width="1" height="1" fill="#94A3B8"/>
        <rect x="13" y="26" width="1" height="1" fill="#070D18"/>
        <rect x="14" y="26" width="2" height="1" fill="#0F172A"/>
        <rect x="16" y="26" width="1" height="1" fill="#1E293B"/>
        <rect x="17" y="26" width="1" height="1" fill="#070D18"/>
        <rect x="18" y="26" width="23" height="1" fill="#334155"/>
        <rect x="41" y="26" width="1" height="1" fill="#070D18"/>
        <rect x="42" y="26" width="1" height="1" fill="#1E293B"/>
        <rect x="43" y="26" width="2" height="1" fill="#0F172A"/>
        <rect x="45" y="26" width="1" height="1" fill="#070D18"/>
        <rect x="46" y="26" width="1" height="1" fill="#94A3B8"/>
        <rect x="47" y="26" width="1" height="1" fill="#CBD5E1"/>
        <rect x="48" y="26" width="1" height="1" fill="#94A3B8"/>
        <rect x="49" y="26" width="1" height="1" fill="#070D18"/>
        <rect x="50" y="26" width="2" height="1" fill="#0F172A"/>
        <rect x="52" y="26" width="1" height="1" fill="#1E293B"/>
        <rect x="53" y="26" width="1" height="1" fill="#070D18"/>
        <rect x="54" y="26" width="4" height="1" fill="#475569"/>
        <rect x="58" y="26" width="1" height="1" fill="#070D18"/>
        <rect x="3" y="27" width="3" height="1" fill="#070D18"/>
        <rect x="6" y="27" width="1" height="1" fill="#1E293B"/>
        <rect x="7" y="27" width="2" height="1" fill="#0F172A"/>
        <rect x="9" y="27" width="1" height="1" fill="#070D18"/>
        <rect x="10" y="27" width="3" height="1" fill="#CBD5E1"/>
        <rect x="13" y="27" width="1" height="1" fill="#070D18"/>
        <rect x="14" y="27" width="2" height="1" fill="#0F172A"/>
        <rect x="16" y="27" width="1" height="1" fill="#1E293B"/>
        <rect x="17" y="27" width="1" height="1" fill="#070D18"/>
        <rect x="18" y="27" width="23" height="1" fill="#334155"/>
        <rect x="41" y="27" width="1" height="1" fill="#070D18"/>
        <rect x="42" y="27" width="1" height="1" fill="#1E293B"/>
        <rect x="43" y="27" width="2" height="1" fill="#0F172A"/>
        <rect x="45" y="27" width="1" height="1" fill="#070D18"/>
        <rect x="46" y="27" width="3" height="1" fill="#CBD5E1"/>
        <rect x="49" y="27" width="1" height="1" fill="#070D18"/>
        <rect x="50" y="27" width="2" height="1" fill="#0F172A"/>
        <rect x="52" y="27" width="1" height="1" fill="#1E293B"/>
        <rect x="53" y="27" width="1" height="1" fill="#070D18"/>
        <rect x="54" y="27" width="3" height="1" fill="#334155"/>
        <rect x="57" y="27" width="1" height="1" fill="#070D18"/>
        <rect x="5" y="28" width="1" height="1" fill="#070D18"/>
        <rect x="6" y="28" width="1" height="1" fill="#1E293B"/>
        <rect x="7" y="28" width="2" height="1" fill="#0F172A"/>
        <rect x="9" y="28" width="1" height="1" fill="#070D18"/>
        <rect x="10" y="28" width="1" height="1" fill="#94A3B8"/>
        <rect x="11" y="28" width="1" height="1" fill="#CBD5E1"/>
        <rect x="12" y="28" width="1" height="1" fill="#94A3B8"/>
        <rect x="13" y="28" width="1" height="1" fill="#070D18"/>
        <rect x="14" y="28" width="2" height="1" fill="#0F172A"/>
        <rect x="16" y="28" width="1" height="1" fill="#1E293B"/>
        <rect x="17" y="28" width="1" height="1" fill="#070D18"/>
        <rect x="18" y="28" width="7" height="1" fill="#334155"/>
        <rect x="25" y="28" width="9" height="1" fill="#070D18"/>
        <rect x="34" y="28" width="7" height="1" fill="#334155"/>
        <rect x="41" y="28" width="1" height="1" fill="#070D18"/>
        <rect x="42" y="28" width="1" height="1" fill="#1E293B"/>
        <rect x="43" y="28" width="2" height="1" fill="#0F172A"/>
        <rect x="45" y="28" width="1" height="1" fill="#070D18"/>
        <rect x="46" y="28" width="1" height="1" fill="#94A3B8"/>
        <rect x="47" y="28" width="1" height="1" fill="#CBD5E1"/>
        <rect x="48" y="28" width="1" height="1" fill="#94A3B8"/>
        <rect x="49" y="28" width="1" height="1" fill="#070D18"/>
        <rect x="50" y="28" width="2" height="1" fill="#0F172A"/>
        <rect x="52" y="28" width="1" height="1" fill="#1E293B"/>
        <rect x="53" y="28" width="5" height="1" fill="#070D18"/>
        <rect x="5" y="29" width="1" height="1" fill="#070D18"/>
        <rect x="6" y="29" width="1" height="1" fill="#1E293B"/>
        <rect x="7" y="29" width="3" height="1" fill="#0F172A"/>
        <rect x="10" y="29" width="3" height="1" fill="#070D18"/>
        <rect x="13" y="29" width="3" height="1" fill="#0F172A"/>
        <rect x="16" y="29" width="1" height="1" fill="#1E293B"/>
        <rect x="17" y="29" width="24" height="1" fill="#070D18"/>
        <rect x="41" y="29" width="1" height="1" fill="#070D18"/>
        <rect x="42" y="29" width="1" height="1" fill="#1E293B"/>
        <rect x="43" y="29" width="3" height="1" fill="#0F172A"/>
        <rect x="46" y="29" width="3" height="1" fill="#070D18"/>
        <rect x="49" y="29" width="3" height="1" fill="#0F172A"/>
        <rect x="52" y="29" width="1" height="1" fill="#1E293B"/>
        <rect x="53" y="29" width="1" height="1" fill="#070D18"/>
        <rect x="6" y="30" width="1" height="1" fill="#070D18"/>
        <rect x="7" y="30" width="2" height="1" fill="#1E293B"/>
        <rect x="9" y="30" width="5" height="1" fill="#0F172A"/>
        <rect x="14" y="30" width="2" height="1" fill="#1E293B"/>
        <rect x="16" y="30" width="1" height="1" fill="#070D18"/>
        <rect x="42" y="30" width="1" height="1" fill="#070D18"/>
        <rect x="43" y="30" width="2" height="1" fill="#1E293B"/>
        <rect x="45" y="30" width="5" height="1" fill="#0F172A"/>
        <rect x="50" y="30" width="2" height="1" fill="#1E293B"/>
        <rect x="52" y="30" width="1" height="1" fill="#070D18"/>
        <rect x="7" y="31" width="1" height="1" fill="#070D18"/>
        <rect x="8" y="31" width="7" height="1" fill="#1E293B"/>
        <rect x="15" y="31" width="1" height="1" fill="#070D18"/>
        <rect x="43" y="31" width="1" height="1" fill="#070D18"/>
        <rect x="44" y="31" width="7" height="1" fill="#1E293B"/>
        <rect x="51" y="31" width="1" height="1" fill="#070D18"/>
        <rect x="8" y="32" width="7" height="1" fill="#070D18"/>
        <rect x="44" y="32" width="7" height="1" fill="#070D18"/>
      </g>
      <g id="wheel-spin-b">
        <rect x="10" y="26" width="1" height="1" fill="#CBD5E1"/>
        <rect x="11" y="26" width="1" height="1" fill="#94A3B8"/>
        <rect x="12" y="26" width="1" height="1" fill="#CBD5E1"/>
        <rect x="10" y="27" width="1" height="1" fill="#94A3B8"/>
        <rect x="11" y="27" width="1" height="1" fill="#CBD5E1"/>
        <rect x="12" y="27" width="1" height="1" fill="#94A3B8"/>
        <rect x="10" y="28" width="1" height="1" fill="#CBD5E1"/>
        <rect x="11" y="28" width="1" height="1" fill="#94A3B8"/>
        <rect x="12" y="28" width="1" height="1" fill="#CBD5E1"/>
        <rect x="11" y="24" width="1" height="1" fill="#334155"/>
        <rect x="11" y="30" width="1" height="1" fill="#334155"/>
        <rect x="7" y="27" width="1" height="1" fill="#334155"/>
        <rect x="15" y="27" width="1" height="1" fill="#334155"/>
        <rect x="46" y="26" width="1" height="1" fill="#CBD5E1"/>
        <rect x="47" y="26" width="1" height="1" fill="#94A3B8"/>
        <rect x="48" y="26" width="1" height="1" fill="#CBD5E1"/>
        <rect x="46" y="27" width="1" height="1" fill="#94A3B8"/>
        <rect x="47" y="27" width="1" height="1" fill="#CBD5E1"/>
        <rect x="48" y="27" width="1" height="1" fill="#94A3B8"/>
        <rect x="46" y="28" width="1" height="1" fill="#CBD5E1"/>
        <rect x="47" y="28" width="1" height="1" fill="#94A3B8"/>
        <rect x="48" y="28" width="1" height="1" fill="#CBD5E1"/>
        <rect x="47" y="24" width="1" height="1" fill="#334155"/>
        <rect x="47" y="30" width="1" height="1" fill="#334155"/>
        <rect x="43" y="27" width="1" height="1" fill="#334155"/>
        <rect x="51" y="27" width="1" height="1" fill="#334155"/>
      </g>

      {/* Tubo de escape metálico + luz trasera reactiva al frenado */}
      <g id="car-tail-details">
        <rect x="0" y="25" width="2" height="1" fill="#94A3B8"/>
        <rect x="-1" y="26" width="3" height="1" fill="#475569"/>
        <rect x="1" y="19" width="1" height="2" fill="#991B1B"/>
        <g className="car-brake-light">
          <rect x="1" y="19" width="2" height="2" fill="#EF4444"/>
          <rect x="0" y="19" width="1" height="2" fill="#FCA5A5" fillOpacity="0.85"/>
        </g>
      </g>
    </svg>
  )
);

GostiCarSprite.displayName = "GostiCarSprite";
