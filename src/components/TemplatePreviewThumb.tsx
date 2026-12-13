import React from 'react';
import type { PageTemplateDefinition } from '../types/newspaper';

export const TemplatePreviewThumb: React.FC<{ kind: PageTemplateDefinition['previewKind'] }> = ({
  kind,
}) => {
  return (
    <svg
      viewBox="0 0 120 170"
      className="w-full h-full bg-white border border-slate-200 rounded shadow-xs"
      aria-hidden="true"
    >
      <rect width="120" height="170" fill="#ffffff" />

      {kind === 'front' && (
        <>
          <rect x="6" y="7" width="108" height="14" rx="1" fill="#D41724" />
          <rect x="6" y="23" width="108" height="5" fill="#111111" />
          <rect x="6" y="31" width="52" height="7" fill="#7D247B" />
          <rect x="6" y="40" width="28" height="24" fill="#94a3b8" />
          <rect x="36" y="40" width="22" height="24" fill="#e2e8f0" />
          <rect x="6" y="66" width="52" height="28" fill="#f1f5f9" />
          <rect x="62" y="31" width="52" height="12" fill="#282A7E" />
          <rect x="62" y="45" width="52" height="24" fill="#cbd5e1" />
          <rect x="62" y="71" width="52" height="23" fill="#f1f5f9" />
          <line x1="6" y1="97" x2="114" y2="97" stroke="#111" strokeWidth="1" />
          <rect x="8" y="100" width="104" height="10" fill="#D41724" opacity="0.85" />
          <rect x="6" y="113" width="25" height="19" fill="#94a3b8" />
          <rect x="33" y="113" width="25" height="19" fill="#cbd5e1" />
          <rect x="60" y="113" width="25" height="19" fill="#94a3b8" />
          <rect x="87" y="113" width="27" height="19" fill="#cbd5e1" />
          <rect x="6" y="135" width="25" height="28" fill="#f1f5f9" />
          <rect x="33" y="135" width="52" height="11" fill="#282A7E" />
          <rect x="33" y="148" width="52" height="15" fill="#f1f5f9" />
          <rect x="87" y="135" width="27" height="28" fill="#f1f5f9" />
        </>
      )}

      {kind === 'editorial' && (
        <>
          <circle cx="10" cy="10" r="3.5" fill="#111" />
          <rect x="16" y="7" width="40" height="6" fill="#111" />
          <line x1="6" y1="16" x2="114" y2="16" stroke="#111" strokeWidth="0.8" />
          <rect x="6" y="20" width="30" height="143" fill="#fff" stroke="#1f2937" strokeWidth="1" />
          <rect x="8" y="22" width="26" height="6" fill="#D41724" />
          <rect x="8" y="31" width="12" height="128" fill="#f1f5f9" />
          <rect x="22" y="31" width="12" height="128" fill="#f1f5f9" />
          <rect x="40" y="20" width="74" height="10" fill="#1e293b" />
          <rect x="40" y="32" width="74" height="36" fill="#f1f5f9" />
          <line x1="40" y1="71" x2="114" y2="71" stroke="#111" strokeWidth="0.8" />
          <rect x="40" y="74" width="74" height="8" fill="#1e293b" />
          <rect x="40" y="84" width="20" height="26" fill="#94a3b8" />
          <rect x="62" y="84" width="52" height="26" fill="#f1f5f9" />
          <line x1="40" y1="113" x2="114" y2="113" stroke="#111" strokeWidth="0.8" />
          <rect x="40" y="116" width="74" height="22" fill="#f1f5f9" />
          <line x1="40" y1="140" x2="114" y2="140" stroke="#111" strokeWidth="0.8" />
          <rect x="40" y="143" width="74" height="20" fill="#f1f5f9" />
        </>
      )}

      {kind === 'standard' && (
        <>
          <circle cx="10" cy="10" r="3.5" fill="#111" />
          <rect x="16" y="7" width="40" height="6" fill="#111" />
          <line x1="6" y1="16" x2="114" y2="16" stroke="#111" strokeWidth="0.8" />
          <rect x="6" y="20" width="108" height="11" fill="#1e293b" />
          <rect x="6" y="34" width="20" height="58" fill="#f1f5f9" />
          <rect x="28" y="34" width="64" height="36" fill="#94a3b8" />
          <rect x="28" y="72" width="64" height="20" fill="#f1f5f9" />
          <rect x="94" y="34" width="20" height="58" fill="#f1f5f9" />
          <line x1="6" y1="95" x2="114" y2="95" stroke="#111" strokeWidth="0.8" />
          <rect x="6" y="99" width="52" height="12" fill="#7D247B" />
          <rect x="6" y="113" width="52" height="50" fill="#f1f5f9" />
          <rect x="62" y="99" width="52" height="12" fill="#1e293b" />
          <rect x="62" y="113" width="30" height="24" fill="#cbd5e1" />
          <rect x="94" y="113" width="20" height="50" fill="#f1f5f9" />
          <rect x="62" y="139" width="30" height="24" fill="#f1f5f9" />
        </>
      )}

      {kind === 'photo' && (
        <>
          <rect x="6" y="7" width="108" height="12" fill="#111" />
          <rect x="6" y="22" width="72" height="50" fill="#94a3b8" />
          <rect x="81" y="22" width="33" height="50" fill="#f1f5f9" />
          <rect x="6" y="76" width="52" height="36" fill="#cbd5e1" />
          <rect x="62" y="76" width="52" height="36" fill="#94a3b8" />
          <line x1="6" y1="116" x2="114" y2="116" stroke="#111" strokeWidth="0.8" />
          <rect x="6" y="120" width="25" height="43" fill="#f1f5f9" />
          <rect x="33" y="120" width="25" height="43" fill="#f1f5f9" />
          <rect x="62" y="120" width="25" height="43" fill="#f1f5f9" />
          <rect x="89" y="120" width="25" height="43" fill="#f1f5f9" />
        </>
      )}

      {kind === 'breaking' && (
        <>
          <rect x="6" y="18" width="108" height="7" fill="#C7192D" />
          <rect x="6" y="27" width="108" height="14" fill="#111" />
          <rect x="6" y="44" width="108" height="46" fill="#64748b" />
          <rect x="6" y="94" width="108" height="34" fill="#f1f5f9" />
          <rect x="6" y="132" width="52" height="31" fill="#f8fafc" stroke="#cbd5e1" />
          <rect x="62" y="132" width="52" height="31" fill="#f8fafc" stroke="#cbd5e1" />
        </>
      )}

      {kind === 'political' && (
        <>
          <rect x="6" y="18" width="108" height="12" fill="#282A7E" />
          <rect x="6" y="33" width="72" height="28" fill="#94a3b8" />
          <rect x="6" y="64" width="72" height="32" fill="#f1f5f9" />
          <rect x="81" y="33" width="33" height="63" fill="#f5f3ff" stroke="#7D247B" />
          <rect x="6" y="100" width="108" height="8" fill="#7D247B" />
          <rect x="6" y="111" width="108" height="52" fill="#f1f5f9" />
        </>
      )}

      {kind === 'feature' && (
        <>
          <rect x="6" y="18" width="108" height="14" fill="#C7192D" opacity="0.85" />
          <rect x="6" y="35" width="108" height="42" fill="#94a3b8" />
          <rect x="6" y="81" width="78" height="82" fill="#f1f5f9" />
          <rect x="87" y="81" width="27" height="82" fill="#fef2f2" stroke="#C7192D" />
        </>
      )}

      {kind === 'ad' && (
        <>
          <rect x="6" y="18" width="108" height="42" fill="#fffbeb" stroke="#b45309" strokeWidth="1.2" />
          <rect x="6" y="64" width="52" height="46" fill="#eff6ff" stroke="#1d4ed8" />
          <rect x="62" y="64" width="52" height="46" fill="#fdf2f8" stroke="#9d174d" />
          <rect x="6" y="114" width="34" height="49" fill="#f8fafc" stroke="#334155" />
          <rect x="43" y="114" width="34" height="49" fill="#f0fdf4" stroke="#15803d" />
          <rect x="80" y="114" width="34" height="49" fill="#ffffff" stroke="#111" strokeDasharray="2 2" />
        </>
      )}

      {kind === 'district' && (
        <>
          <rect x="6" y="18" width="108" height="7" fill="#1e293b" />
          <rect x="6" y="28" width="52" height="44" fill="#f1f5f9" />
          <rect x="62" y="28" width="52" height="44" fill="#e2e8f0" />
          <line x1="6" y1="75" x2="114" y2="75" stroke="#334155" strokeWidth="0.8" />
          <rect x="6" y="78" width="25" height="42" fill="#f1f5f9" />
          <rect x="33" y="78" width="25" height="42" fill="#f1f5f9" />
          <rect x="62" y="78" width="52" height="42" fill="#f8fafc" stroke="#cbd5e1" />
          <rect x="6" y="124" width="108" height="39" fill="#f1f5f9" />
        </>
      )}

      {kind === 'back' && (
        <>
          <circle cx="10" cy="10" r="3.5" fill="#111" />
          <rect x="16" y="7" width="40" height="6" fill="#111" />
          <line x1="6" y1="16" x2="114" y2="16" stroke="#111" strokeWidth="0.8" />
          <rect x="6" y="19" width="108" height="9" fill="#1e293b" />
          <rect x="6" y="30" width="24" height="46" fill="#f1f5f9" />
          <rect x="32" y="30" width="56" height="28" fill="#94a3b8" />
          <rect x="32" y="60" width="56" height="16" fill="#f1f5f9" />
          <rect x="90" y="30" width="24" height="46" fill="#f1f5f9" />
          <line x1="6" y1="79" x2="114" y2="79" stroke="#111" strokeWidth="0.8" />
          <rect x="6" y="82" width="52" height="10" fill="#931A64" />
          <rect x="6" y="94" width="52" height="50" fill="#f1f5f9" />
          <rect x="62" y="82" width="52" height="10" fill="#C7192D" />
          <rect x="62" y="94" width="52" height="50" fill="#f1f5f9" />
          <rect x="6" y="148" width="108" height="16" fill="#111111" />
        </>
      )}

      {kind === 'crime' && (
        <>
          <circle cx="10" cy="10" r="3.5" fill="#111" />
          <rect x="16" y="7" width="40" height="6" fill="#111" />
          <line x1="6" y1="16" x2="114" y2="16" stroke="#111" strokeWidth="0.8" />
          <rect x="6" y="19" width="108" height="10" fill="#1e293b" />
          <rect x="6" y="32" width="24" height="48" fill="#f1f5f9" />
          <rect x="32" y="32" width="56" height="30" fill="#94a3b8" />
          <rect x="32" y="64" width="56" height="16" fill="#f1f5f9" />
          <rect x="90" y="32" width="24" height="48" fill="#f1f5f9" />
          <line x1="6" y1="83" x2="114" y2="83" stroke="#111" strokeWidth="0.8" />
          <rect x="6" y="86" width="52" height="10" fill="#931A64" />
          <rect x="6" y="98" width="52" height="38" fill="#f1f5f9" />
          <rect x="62" y="86" width="52" height="10" fill="#C7192D" />
          <rect x="62" y="98" width="52" height="38" fill="#f1f5f9" />
          <rect x="6" y="139" width="108" height="25" fill="#f8fafc" stroke="#1e293b" strokeWidth="0.8" />
        </>
      )}

      {kind === 'civic' && (
        <>
          <circle cx="10" cy="10" r="3.5" fill="#111" />
          <rect x="16" y="7" width="40" height="6" fill="#111" />
          <line x1="6" y1="16" x2="114" y2="16" stroke="#111" strokeWidth="0.8" />
          <rect x="6" y="19" width="108" height="12" fill="#D41724" opacity="0.88" />
          <rect x="6" y="34" width="25" height="22" fill="#94a3b8" />
          <rect x="33.5" y="34" width="25" height="22" fill="#cbd5e1" />
          <rect x="61" y="34" width="25" height="22" fill="#94a3b8" />
          <rect x="88.5" y="34" width="25.5" height="22" fill="#cbd5e1" />
          <rect x="6" y="59" width="25" height="58" fill="#f1f5f9" />
          <rect x="33.5" y="59" width="52.5" height="14" fill="#282A7E" />
          <rect x="33.5" y="75" width="52.5" height="42" fill="#f1f5f9" />
          <rect x="88.5" y="59" width="25.5" height="58" fill="#f1f5f9" />
          <line x1="6" y1="120" x2="114" y2="120" stroke="#111" strokeWidth="0.8" />
          <rect x="6" y="123" width="52" height="41" fill="#f1f5f9" />
          <rect x="62" y="123" width="52" height="41" fill="#f8fafc" stroke="#cbd5e1" />
        </>
      )}

      {kind === 'sports' && (
        <>
          <circle cx="10" cy="10" r="3.5" fill="#111" />
          <rect x="16" y="7" width="40" height="6" fill="#111" />
          <line x1="6" y1="16" x2="114" y2="16" stroke="#111" strokeWidth="0.8" />
          <rect x="6" y="19" width="108" height="7" fill="#282A7E" />
          <rect x="6" y="29" width="76" height="10" fill="#1e293b" />
          <rect x="6" y="41" width="76" height="36" fill="#94a3b8" />
          <rect x="6" y="80" width="76" height="34" fill="#f1f5f9" />
          <rect x="85" y="29" width="29" height="85" fill="#eff6ff" stroke="#282A7E" strokeWidth="0.9" />
          <line x1="6" y1="118" x2="114" y2="118" stroke="#111" strokeWidth="0.8" />
          <rect x="6" y="122" width="52" height="42" fill="#f1f5f9" />
          <rect x="62" y="122" width="52" height="42" fill="#f1f5f9" />
        </>
      )}

      {kind === 'business' && (
        <>
          <circle cx="10" cy="10" r="3.5" fill="#111" />
          <rect x="16" y="7" width="40" height="6" fill="#111" />
          <line x1="6" y1="16" x2="114" y2="16" stroke="#111" strokeWidth="0.8" />
          <rect x="6" y="19" width="108" height="7" fill="#7D247B" />
          <rect x="6" y="29" width="78" height="46" fill="#f1f5f9" />
          <rect x="87" y="29" width="27" height="46" fill="#fffbeb" stroke="#b45309" strokeWidth="0.9" />
          <line x1="6" y1="78" x2="114" y2="78" stroke="#111" strokeWidth="0.8" />
          <rect x="6" y="82" width="108" height="40" fill="#f1f5f9" />
          <rect x="6" y="126" width="52" height="38" fill="#f0fdf4" stroke="#15803d" strokeWidth="0.9" />
          <rect x="62" y="126" width="52" height="38" fill="#eff6ff" stroke="#1d4ed8" strokeWidth="0.9" />
        </>
      )}
    </svg>
  );
};
