// v150 — «Registra uno strumento della società» (versione 392 del database; decisioni del Dottore 20/11 21:52–22:23).
// Schermate: 1 scheda (tipo, esercente, ultime 4 cifre) → 2 riepilogo → 3 esito.
// Solo strumenti della società consegnati alla persona; la carta personale non si registra mai.
// Senza rete non si registra (niente coda nel telefono).
import { useState } from "react";
import { t } from "./i18n";
import { TIPI_STRUMENTO, registraStrumento } from "./spese_strumenti";

const C = { primary: "#5C3D1E", border: "#D4C4A8", muted: "#8B7355", red: "#C0392B", green: "#2E7D32", yellow: "#B7950B", blue: "#1F6FB2", text: "#2D1B0E" };
const st = {
  scheda: { background: "#FFF", border: `1px solid ${C.border}`, borderRadius: 14, padding: 14, margin: "10px 12px" },
  titolo: { fontSize: 16, fontWeight: 800, color: C.primary, margin: "0 0 8px" },
  etichetta: { display: "block", fontSize: 13, fontWeight: 700, color: C.text, margin: "10px 0 4px" },
  campo: { width: "100%", boxSizing: "border-box", padding: "12px 12px", fontSize: 17, border: `1.5px solid ${C.border}`, borderRadius: 10, background: "#FFF" },
};
function Tasto({ children, onClick, colore = C.primary, pieno = true, disabled, grande }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      style={{ width: "100%", padding: grande ? "16px 12px" : "12px 12px", margin: "6px 0", fontSize: grande ? 17 : 15, fontWeight: 700,
        borderRadius: 12, cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.45 : 1,
        background: pieno ? colore : "#FFF", color: pieno ? "#FFF" : colore, border: `2px solid ${colore}` }}>
      {children}
    </button>
  );
}
function Avviso({ tipo = "info", children }) {
  const col = { ok: [C.green, "#E8F5E9"], ko: [C.red, "#FDECEA"], giallo: [C.yellow, "#FEF9E7"], info: [C.blue, "#EAF2FB"] }[tipo];
  return <div style={{ border: `1.5px solid ${col[0]}`, background: col[1], color: col[0], borderRadius: 10, padding: "10px 12px", fontSize: 14, fontWeight: 600, margin: "8px 0", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{children}</div>;
}

export default function RegistraStrumento({ onFatto, onChiudi }) {
  const [passo, setPasso] = useState(1);
  const [tipo, setTipo] = useState("");
  const [esercente, setEsercente] = useState("");
  const [cifre, setCifre] = useState("");
  const [errore, setErrore] = useState("");
  const [lavoro, setLavoro] = useState(false);
  const [fatto, setFatto] = useState(null);

  const manca = !tipo ? t("Scegli il tipo di strumento")
    : esercente.replace(/\s+/g, " ").trim().length < 2 ? t("Scrivi l'esercente (per esempio Visa, Mastercard, la banca)")
    : !/^\d{4}$/.test(cifre) ? t("Scrivi le ultime 4 cifre della carta")
    : "";

  const salva = async () => {
    setLavoro(true); setErrore("");
    const r = await registraStrumento({ tipo, esercente: esercente.replace(/\s+/g, " ").trim(), cifre });
    setLavoro(false);
    if (r.esito === "ok") { setFatto({ nome: r.strumento || `${tipo} ${cifre}`, giaTua: r.giaTua }); setPasso(3); return; }
    setErrore(r.esito === "rete" ? t("Non registrata: rete assente. Riprova quando torna la rete.") : r.messaggio);
  };

  return (
    <div style={st.scheda}>
      <div style={st.titolo}>➕ {t("Registra uno strumento della società")}</div>
      {passo === 1 && (
        <>
          <Avviso tipo="giallo">{t("Solo carte della società consegnate a te. La tua carta personale NON si registra: per quella usa «La mia carta».")}</Avviso>
          <label style={st.etichetta}>{t("Tipo")}</label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 8 }}>
            {TIPI_STRUMENTO.map((v) => (
              <button key={v} type="button" onClick={() => setTipo(v)}
                style={{ padding: "14px 8px", fontSize: 16, fontWeight: 700, borderRadius: 12, cursor: "pointer",
                  border: `2px solid ${tipo === v ? C.primary : C.border}`, background: tipo === v ? C.primary : "#FFF", color: tipo === v ? "#FFF" : C.text }}>
                {t(v)}
              </button>
            ))}
          </div>
          <label style={st.etichetta}>{t("Esercente")}</label>
          <input style={st.campo} value={esercente} onChange={(e) => setEsercente(e.target.value.slice(0, 40))} placeholder="Visa, Mastercard, BPER…" />
          <label style={st.etichetta}>{t("Ultime 4 cifre della carta")}</label>
          <input style={{ ...st.campo, fontSize: 24, fontWeight: 800, letterSpacing: 6 }} inputMode="numeric" value={cifre}
            onChange={(e) => setCifre(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="0000" />
          {manca && (tipo || esercente || cifre) && <div style={{ color: C.red, fontSize: 13, fontWeight: 700, marginTop: 6 }}>{manca}</div>}
          <Tasto grande disabled={!!manca} onClick={() => { setErrore(""); setPasso(2); }}>{t("Avanti")} →</Tasto>
          <Tasto pieno={false} onClick={onChiudi}>{t("Annulla")}</Tasto>
        </>
      )}
      {passo === 2 && (
        <>
          <div style={{ textAlign: "center", padding: "10px 0" }}>
            <div style={{ fontSize: 18, fontWeight: 800 }}>{t(tipo)}</div>
            <div style={{ fontSize: 15, color: C.muted }}>{esercente.replace(/\s+/g, " ").trim()}</div>
            <div style={{ fontSize: 34, fontWeight: 900, letterSpacing: 4, color: C.primary, margin: "8px 0" }}>****{cifre}</div>
          </div>
          <Avviso tipo="info">{t("Controlla le 4 cifre sulla carta che hai in mano.")}</Avviso>
          {errore && <Avviso tipo="ko">{errore}</Avviso>}
          <Tasto grande colore={C.green} disabled={lavoro} onClick={salva}>{lavoro ? t("Salvo…") : "💾 " + t("Salva")}</Tasto>
          <Tasto pieno={false} disabled={lavoro} onClick={() => { setErrore(""); setPasso(1); }}>← {t("Correggi")}</Tasto>
        </>
      )}
      {passo === 3 && (
        <>
          <Avviso tipo="ok">✓ {t(fatto && fatto.giaTua ? "Questa carta era già registrata da te: {n}. È tra i tuoi strumenti." : "Registrata: {n}. Ora è tra i tuoi strumenti.", { n: `${t(tipo)} ${esercente.replace(/\s+/g, " ").trim()} ****${cifre}` })}</Avviso>
          <Tasto grande onClick={() => onFatto(fatto && fatto.nome)}>{t("Avanti")} →</Tasto>
        </>
      )}
    </div>
  );
}
