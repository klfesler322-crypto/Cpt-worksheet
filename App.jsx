import { useState, useEffect, useRef, useCallback } from "react";

// ─── Storage ──────────────────────────────────────────────────────────────────
const db = {
  async get(key) { try { const r = await window.storage.get(key); return r ? JSON.parse(r.value) : null; } catch { return null; } },
  async set(key, val) { try { await window.storage.set(key, JSON.stringify(val)); } catch {} },
};
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function fmtDate(iso) { return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); }

// ─── Voice ────────────────────────────────────────────────────────────────────
function useVoice() {
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [availableVoices, setAvailableVoices] = useState([]);
  const [selectedVoiceName, setSelectedVoiceName] = useState(() => { try { return localStorage.getItem("cpt-voice") || ""; } catch { return ""; } });
  const recogRef = useRef(null);
  const synth = window.speechSynthesis;

  useEffect(() => {
    const load = () => {
      const english = synth.getVoices().filter(v => v.lang.startsWith("en"));
      setAvailableVoices(english);
      if (!localStorage.getItem("cpt-voice") && english.length) {
        const preferred = english.find(v => /Samantha|Karen|Nicky|Moira|Fiona|Victoria/i.test(v.name)) || english[0];
        setSelectedVoiceName(preferred.name);
      }
    };
    load();
    synth.addEventListener("voiceschanged", load);
    return () => synth.removeEventListener("voiceschanged", load);
  }, []);

  const selectVoice = useCallback((name) => {
    setSelectedVoiceName(name);
    try { localStorage.setItem("cpt-voice", name); } catch {}
  }, []);

  const speak = useCallback((text) => {
    if (!voiceOn) return;
    synth.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.rate = 0.92; utt.pitch = 1; utt.volume = 1;
    const chosen = synth.getVoices().find(v => v.name === selectedVoiceName) || synth.getVoices().find(v => v.lang.startsWith("en"));
    if (chosen) utt.voice = chosen;
    utt.onstart = () => setSpeaking(true);
    utt.onend = () => setSpeaking(false);
    utt.onerror = () => setSpeaking(false);
    synth.speak(utt);
  }, [voiceOn, selectedVoiceName]);

  const stopSpeaking = useCallback(() => { synth.cancel(); setSpeaking(false); }, []);

  const listen = useCallback((onResult, onEnd) => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { alert("Speech recognition not available. Try Safari on iPhone."); return; }
    stopSpeaking();
    const rec = new SR();
    rec.continuous = false; rec.interimResults = false; rec.lang = "en-US";

    // Safety timeout — if nothing happens in 10s, unfreeze
    const timeout = setTimeout(() => {
      try { rec.stop(); } catch {}
      setListening(false);
      onEnd?.();
    }, 10000);

    rec.onstart = () => setListening(true);
    rec.onresult = e => { clearTimeout(timeout); onResult(e.results[0][0].transcript); };
    rec.onend = () => { clearTimeout(timeout); setListening(false); onEnd?.(); };
    rec.onerror = e => {
      clearTimeout(timeout);
      setListening(false); onEnd?.();
      if (e.error === "not-allowed") alert("Microphone blocked.\n\nIn the Claude preview this is expected — mic access is sandboxed. On your iPhone as a home screen app it works fine — Safari will ask for permission the first time.");
    };
    recogRef.current = rec;
    try { rec.start(); } catch { clearTimeout(timeout); setListening(false); }
  }, [stopSpeaking]);

  const stopListening = useCallback(() => { recogRef.current?.stop(); setListening(false); }, []);

  return { speak, stopSpeaking, listen, stopListening, speaking, listening, voiceOn, setVoiceOn, availableVoices, selectedVoiceName, selectVoice };
}

// ─── Emotions ─────────────────────────────────────────────────────────────────
const EMOTION_CATS = [
  { name: "Fear & Anxiety",       color: "#5170B8", emotions: ["Afraid","Anxious","Apprehensive","Dread","Nervous","On edge","Panicked","Scared","Terrified","Uneasy","Worried"] },
  { name: "Sadness & Grief",      color: "#7B5BA6", emotions: ["Dejected","Depressed","Despairing","Empty","Grieving","Heartbroken","Hopeless","Lonely","Melancholy","Sad","Sorrowful"] },
  { name: "Anger & Frustration",  color: "#B85252", emotions: ["Angry","Annoyed","Bitter","Contemptuous","Disgusted","Enraged","Frustrated","Furious","Hostile","Irritated","Resentful"] },
  { name: "Shame & Guilt",        color: "#B07030", emotions: ["Ashamed","Defective","Embarrassed","Guilty","Humiliated","Inadequate","Regretful","Self-conscious","Worthless"] },
  { name: "Numbness & Confusion", color: "#5A8A7A", emotions: ["Bewildered","Conflicted","Confused","Detached","Disconnected","Frozen","Numb","Overwhelmed","Shocked"] },
  { name: "Relief & Hope",        color: "#3D8B72", emotions: ["Accepting","Calm","Content","Empowered","Grateful","Hopeful","Lighter","Peaceful","Relieved","Safe","Settled"] },
];
const ALL_EMOTIONS = EMOTION_CATS.flatMap(c => c.emotions);

// ─── Patterns ─────────────────────────────────────────────────────────────────
const PATTERNS = [
  { name: "Jumping to Conclusions",    desc: "Assuming you know what others think, or predicting the future, without enough evidence." },
  { name: "Exaggerating / Minimizing", desc: "Blowing something out of proportion — or shrinking it inappropriately." },
  { name: "Ignoring Important Parts",  desc: "Focusing on one detail and ignoring other relevant information." },
  { name: "Overgeneralizing",          desc: "Drawing a sweeping conclusion from a single event. Using words like always, never, everyone." },
  { name: "All-or-Nothing Thinking",   desc: "Seeing things in black-and-white with no middle ground." },
  { name: "Emotional Reasoning",       desc: '"I feel like a burden, so I must be one." Feelings aren\'t facts.' },
  { name: "Overly Responsible",        desc: "Taking on more blame than is warranted. Holding yourself accountable for things outside your control." },
  { name: "Blaming Others",            desc: "Holding others entirely responsible for your pain without acknowledging other factors." },
  { name: "Should / Must Statements",  desc: "Rigid rules about how you or others must behave." },
  { name: "Disregarding the Positive", desc: "Discounting positive experiences so they don't count." },
];

// ─── Steps ────────────────────────────────────────────────────────────────────
const STEPS = [
  { id:"situation",          section:"A",   label:"Situation",            type:"textarea",   question:"Describe the situation or event.",                              description:"Write down what actually happened — the observable facts, not your interpretation. Think of what a video camera would record: who was there, what occurred, when and where.", hint:"Facts only — no interpretations yet.", placeholder:"e.g., My friend didn't respond to my text for two days.", speakHint:"Describe what happened, sticking to the facts." },
  { id:"stuck_point",        section:"B",   label:"Thought / Stuck Point",type:"stuck_point",question:"What thought or stuck point do you want to examine?",           description:"A stuck point is a specific belief that keeps you distressed. It's the firm conclusion you've drawn from what happened — about yourself, other people, or the world. After writing it, rate how strongly you believe it right now.", hint:"Write it as one clear statement, then rate 0–100%.", placeholder:'"She doesn\'t care about me." or "I should have prevented this."', speakHint:"State your stuck point as one clear belief.", hasSuggestions:true },
  { id:"emotions",           section:"C",   label:"Emotions",             type:"emotions",   question:"What emotions do you feel when you have this thought?",          description:"Identify what you feel emotionally when this stuck point comes up. Rate the intensity of each from 0 to 100.", hint:"Select emotions and rate each 0–100.", speakHint:"Say the name of an emotion to add it. Say done when finished." },
  { id:"evidence_for",       section:"D1",  label:"Evidence For",         type:"textarea",   question:"Evidence for?",                                                 description:"What concrete, observable facts support this stuck point? Feelings and assumptions don't count as evidence here.", hint:"Facts only. What would a camera have captured?", placeholder:"e.g., She did not reply for 48 hours.", speakHint:"Describe any concrete facts that support this belief." },
  { id:"evidence_against",   section:"D2",  label:"Evidence Against",     type:"textarea",   question:"Evidence against?",                                             description:"What concrete facts contradict or complicate this stuck point? Actively search for what you might be filtering out.", hint:"Consider past patterns and information you might be overlooking.", placeholder:"e.g., She has responded quickly many times before.", speakHint:"Describe any facts that go against this belief." },
  { id:"habit_or_fact",      section:"D3",  label:"Habit or Fact?",       type:"textarea",   question:"Is this a habit or a fact?",                                    description:"Some thoughts feel like facts simply because we've thought them so many times they've become automatic. A fact is something you can point to with actual evidence.", hint:"Has this thought become automatic? Or can you point to specific facts that prove it?", placeholder:"e.g., This feels true because I've believed it for years, but it's a habit.", speakHint:"Describe whether this is a habit of thinking or a provable fact." },
  { id:"not_all_info",       section:"D4",  label:"Not All Information",  type:"textarea",   question:"Are you not including all of the information?",                 description:"When we're distressed, we tend to narrow in on certain details and leave out others that don't fit the conclusion we've already drawn.", hint:"What relevant information might you be leaving out?", placeholder:"e.g., I haven't considered that she mentioned having a rough week.", speakHint:"Describe any information you might be leaving out of the picture." },
  { id:"all_or_none",        section:"D5",  label:"All-or-None?",         type:"textarea",   question:"Are you thinking in all-or-none terms?",                        description:"Stuck points often contain absolute language like always, never, everyone, or nothing. Real situations almost always have more nuance.", hint:"Does your stuck point use absolute language? What's a more nuanced version?", placeholder:'"She never responds" — actually she usually does. This is one time.', speakHint:"Describe whether this thought uses black and white thinking." },
  { id:"extreme_exaggerated",section:"D6",  label:"Extreme or Exaggerated?",type:"textarea", question:"Is this thought extreme or exaggerated?",                       description:"Even when something is partly true, our minds under stress can amplify it far beyond what the evidence supports.", hint:"Is the conclusion proportionate to what actually happened?", placeholder:"e.g., One delayed text probably doesn't mean the entire friendship is over.", speakHint:"Describe whether this belief is amplified beyond what the evidence supports." },
  { id:"one_piece",          section:"D7",  label:"Focused on One Piece?",type:"textarea",   question:"Are you focused on just one piece of the situation?",            description:"Sometimes we fixate on a single detail and let it stand in for the whole situation, ignoring everything else.", hint:"What's the bigger picture this detail is being taken out of?", placeholder:"e.g., I'm fixating on the lack of reply and ignoring our recent interactions.", speakHint:"Describe whether you're zoomed in on one detail and missing the bigger picture." },
  { id:"source_dependable",  section:"D8",  label:"Source Dependable?",   type:"textarea",   question:"Is the source of this belief dependable?",                      description:"Where did this belief come from? Information from a distressed state or a traumatic moment may not be a reliable reporter of truth.", hint:"Where did this belief come from? Is that source trustworthy?", placeholder:"e.g., This belief came from my own assumption, not from anything she actually said.", speakHint:"Describe where this belief came from and whether that source is reliable." },
  { id:"possible_vs_likely", section:"D9",  label:"Possible vs. Likely?", type:"textarea",   question:"Are you confusing possible with likely?",                       description:"Almost anything is technically possible. But possible and likely are very different things.", hint:"It's possible, but is it actually likely given all the evidence?", placeholder:"e.g., It's possible she's upset with me, but it's more likely she's just been busy.", speakHint:"Describe whether you're treating a worst case scenario as the most probable one." },
  { id:"feelings_or_facts",  section:"D10", label:"Feelings or Facts?",   type:"textarea",   question:"Are you basing this on feelings or facts?",                     description:"Emotional reasoning is when we use how we feel as proof of what's true. Feelings are real, but they are not objective reporters of reality.", hint:"Are you treating a feeling as if it were evidence?", placeholder:"e.g., I feel dismissed, but feeling dismissed doesn't prove I was.", speakHint:"Describe whether this belief is based on a feeling rather than on facts." },
  { id:"unrelated_parts",    section:"D11", label:"Unrelated Parts?",     type:"textarea",   question:"Are you focused on parts that are unrelated to the stuck point?", description:"Sometimes our reasoning drifts toward details that feel emotionally significant but don't actually connect logically to the conclusion.", hint:"Is everything in your reasoning actually relevant to this specific belief?", placeholder:"e.g., I'm pulling in an old unrelated memory.", speakHint:"Describe whether unrelated thoughts or memories are driving this belief." },
  { id:"patterns",           section:"E",   label:"Problematic Patterns", type:"patterns",   question:"Which problematic thinking patterns are present?",               description:"Look back at everything you've written. Which of these patterns show up in your stuck point? You may find more than one.", hint:"Select all that apply.", speakHint:"Say a pattern name to select it. Say done when finished." },
  { id:"alternative_thought",section:"F",   label:"Alternative Thought",  type:"textarea",   question:"What is a more balanced, accurate alternative thought?",         description:"Based on everything you've examined, write a new thought that more completely and fairly represents the situation. It should feel believable, even if not certain.", hint:'Try: "It\'s possible that…" or "A more complete picture is…"', placeholder:'"She may be busy. One delayed reply doesn\'t mean she doesn\'t care."', speakHint:"Speak a more balanced way to think about this situation." },
  { id:"re_belief",          section:"G",   label:"Re-Rate Belief",       type:"re_belief",  question:"Re-rate your belief in the original stuck point.",               description:"After working through all of those questions, how much do you now believe the original stuck point? Rate it again on the same 0–100% scale.", hint:"0% = don't believe it at all. 100% = completely certain.", speakHint:"Say a number from zero to one hundred to rate how much you believe this now." },
  { id:"re_emotions",        section:"H",   label:"Emotions (re-rated)",  type:"emotions",   question:"Re-rate your emotions now.",                                    description:"After working through the challenging questions, check in with how you feel. Notice any shifts — even subtle ones.", hint:"Re-rate the same emotions or add new ones.", speakHint:"Say the name of an emotion to add it. Say done when finished." },
];

const SEC = {
  A:   { bg:"#EEF6F3", accent:"#4A9B84", label:"Situation" },
  B:   { bg:"#EEF2F9", accent:"#5B7FC4", label:"Thought / Stuck Point" },
  C:   { bg:"#F5F0F9", accent:"#8B65C1", label:"Emotions" },
  D1:  { bg:"#FDF6EE", accent:"#B87830", label:"Challenging Thoughts" },
  D2:  { bg:"#FDF6EE", accent:"#B87830", label:"Challenging Thoughts" },
  D3:  { bg:"#FDF6EE", accent:"#B87830", label:"Challenging Thoughts" },
  D4:  { bg:"#FDF6EE", accent:"#B87830", label:"Challenging Thoughts" },
  D5:  { bg:"#FDF6EE", accent:"#B87830", label:"Challenging Thoughts" },
  D6:  { bg:"#FDF6EE", accent:"#B87830", label:"Challenging Thoughts" },
  D7:  { bg:"#FDF6EE", accent:"#B87830", label:"Challenging Thoughts" },
  D8:  { bg:"#FDF6EE", accent:"#B87830", label:"Challenging Thoughts" },
  D9:  { bg:"#FDF6EE", accent:"#B87830", label:"Challenging Thoughts" },
  D10: { bg:"#FDF6EE", accent:"#B87830", label:"Challenging Thoughts" },
  D11: { bg:"#FDF6EE", accent:"#B87830", label:"Challenging Thoughts" },
  E:   { bg:"#FDF0F0", accent:"#B85252", label:"Problematic Patterns" },
  F:   { bg:"#EEF6F3", accent:"#3D8B72", label:"Alternative Thought" },
  G:   { bg:"#EEF2F9", accent:"#5B7FC4", label:"Re-Rate Belief" },
  H:   { bg:"#F5F0F9", accent:"#7B5BA6", label:"Emotions (re-rated)" },
};
const UNIQUE_SECS = ["A","B","C","D","E","F","G","H"];
const secGroup = s => s.section.startsWith("D") ? "D" : s.section;

// ─── AI suggestions ───────────────────────────────────────────────────────────
async function fetchSuggestions(situation, existing = []) {
  const note = existing.length ? `\n\nDon't repeat:\n${existing.map(s => `- ${s}`).join("\n")}` : "";
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: "claude-sonnet-4-6", max_tokens: 800,
      messages: [{ role: "user", content: `You are helping someone use a CPT Challenging Beliefs Worksheet. Suggest 5 stuck points — specific first-person belief statements — based on this situation. Cover CPT themes (safety, trust, power/control, esteem, intimacy) where relevant.${note}\n\nSituation: ${situation || "(not described)"}\n\nReturn ONLY a JSON array of 5 strings. No explanation, no markdown.` }]
    })
  });
  const data = await res.json();
  const text = data.content?.map(b => b.text || "").join("") || "[]";
  return JSON.parse(text.replace(/```json|```/g, "").trim());
}

// ─── Shared ───────────────────────────────────────────────────────────────────
const Lbl = { fontSize: 11, fontWeight: 700, color: "#AAA", letterSpacing: "0.1em", textTransform: "uppercase", fontFamily: "system-ui", marginBottom: 8, display: "block" };

function MicBtn({ onPress, listening, accent, label = "Speak answer" }) {
  return (
    <button onClick={onPress} style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 18px", borderRadius: 100, border: `2px solid ${listening ? "#E05555" : accent}`, background: listening ? "#FEF0F0" : "rgba(255,255,255,0.9)", color: listening ? "#E05555" : accent, fontSize: 14, fontFamily: "system-ui", fontWeight: 700, cursor: "pointer", boxShadow: listening ? "0 0 0 4px rgba(224,85,85,0.15)" : "none", transition: "all 0.2s" }}>
      <span style={{ fontSize: 18 }}>{listening ? "⏹" : "🎙"}</span>
      {listening ? "Listening… tap to stop" : label}
    </button>
  );
}

function Transcript({ text }) {
  if (!text) return null;
  return <div style={{ marginTop: 10, padding: "8px 12px", background: "#F0F7F4", border: "1px solid #B8DDD3", borderRadius: 8, fontSize: 13, color: "#2D6B5A", fontFamily: "Georgia, serif", fontStyle: "italic" }}>"{text}"</div>;
}

// ─── Emotion Picker ───────────────────────────────────────────────────────────
function EmotionPicker({ selected, onToggle, onRate, previous = [], voice }) {
  const [cat, setCat] = useState(0);
  const [custom, setCustom] = useState("");
  const [transcript, setTranscript] = useState("");
  const isSel = n => selected.some(e => e.name === n);
  const C = EMOTION_CATS[cat];

  const handleMic = () => {
    if (voice.listening) { voice.stopListening(); return; }
    voice.listen(t => {
      setTranscript(t);
      const lower = t.toLowerCase().trim();
      if (lower === "done" || lower === "finished") return;
      const match = ALL_EMOTIONS.find(e => lower.includes(e.toLowerCase())) || ALL_EMOTIONS.find(e => e.toLowerCase().includes(lower));
      if (match && !isSel(match)) onToggle({ name: match, intensity: 50 });
    });
  };

  return (
    <div>
      {previous.length > 0 && selected.length === 0 && (
        <button onClick={() => previous.forEach(e => onToggle({ ...e }))} style={{ width: "100%", padding: "10px", borderRadius: 10, border: "1.5px dashed #8B65C1", background: "#F9F5FF", color: "#8B65C1", fontSize: 14, cursor: "pointer", fontFamily: "system-ui", marginBottom: 14, fontWeight: 600 }}>
          ↑ Load emotions from Section C to re-rate
        </button>
      )}
      {selected.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <span style={Lbl}>Selected — drag to rate 0–100</span>
          {selected.map(e => (
            <div key={e.name} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
              <button onClick={() => onToggle(e)} style={{ background: "#FEF0F0", border: "1.5px solid #F5C6C6", borderRadius: 100, padding: "4px 10px", fontSize: 13, cursor: "pointer", fontFamily: "system-ui", color: "#B85252", whiteSpace: "nowrap" }}>{e.name} ✕</button>
              <input type="range" min={0} max={100} value={e.intensity} onChange={ev => onRate(e.name, +ev.target.value)} style={{ flex: 1, accentColor: "#7B5BA6" }} />
              <span style={{ fontSize: 14, fontWeight: 700, color: "#555", fontFamily: "system-ui", width: 28, textAlign: "right" }}>{e.intensity}</span>
            </div>
          ))}
          <div style={{ height: 1, background: "#EEE", margin: "12px 0 14px" }} />
        </div>
      )}
      <div style={{ marginBottom: 14 }}>
        <MicBtn onPress={handleMic} listening={voice.listening} accent="#8B65C1" label="Say an emotion to add it" />
        <Transcript text={transcript} />
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
        {EMOTION_CATS.map((c, i) => <button key={c.name} onClick={() => setCat(i)} style={{ padding: "5px 10px", borderRadius: 100, fontSize: 12, cursor: "pointer", fontFamily: "system-ui", fontWeight: cat === i ? 700 : 500, border: `1.5px solid ${c.color}`, background: cat === i ? c.color : "transparent", color: cat === i ? "#fff" : c.color }}>{c.name}</button>)}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginBottom: 12 }}>
        {C.emotions.map(em => { const sel = isSel(em); return <button key={em} onClick={() => onToggle({ name: em, intensity: 50 })} style={{ padding: "6px 13px", borderRadius: 100, fontSize: 14, cursor: "pointer", fontFamily: "Georgia, serif", border: `1.5px solid ${sel ? C.color : "#DDD"}`, background: sel ? C.color : "#FAFAFA", color: sel ? "#FFF" : "#444" }}>{em}</button>; })}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <input value={custom} onChange={e => setCustom(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && custom.trim() && !isSel(custom.trim())) { onToggle({ name: custom.trim(), intensity: 50 }); setCustom(""); } }} placeholder="Add your own…" style={{ flex: 1, border: "1.5px solid #DDD", borderRadius: 8, padding: "9px 12px", fontSize: 14, fontFamily: "Georgia, serif", color: "#444", background: "#FAFAFA", outline: "none" }} />
        <button onClick={() => { if (custom.trim() && !isSel(custom.trim())) { onToggle({ name: custom.trim(), intensity: 50 }); setCustom(""); } }} disabled={!custom.trim()} style={{ padding: "9px 14px", borderRadius: 8, background: custom.trim() ? "#7B5BA6" : "#DDD", color: "#FFF", border: "none", fontSize: 14, cursor: custom.trim() ? "pointer" : "not-allowed", fontFamily: "system-ui", fontWeight: 600 }}>Add</button>
      </div>
    </div>
  );
}

// ─── Patterns Picker ──────────────────────────────────────────────────────────
function PatternsPicker({ selected, onToggle, voice }) {
  const [transcript, setTranscript] = useState("");
  const handleMic = () => {
    if (voice.listening) { voice.stopListening(); return; }
    voice.listen(t => {
      setTranscript(t);
      const match = PATTERNS.find(p => t.toLowerCase().includes(p.name.toLowerCase().split(" ")[0].toLowerCase()));
      if (match) onToggle(match.name);
    });
  };
  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <MicBtn onPress={handleMic} listening={voice.listening} accent="#B85252" label="Say a pattern name to select it" />
        <Transcript text={transcript} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {PATTERNS.map(p => { const sel = selected.includes(p.name); return (
          <button key={p.name} onClick={() => onToggle(p.name)} style={{ textAlign: "left", padding: "13px 14px", borderRadius: 12, border: `1.5px solid ${sel ? "#B85252" : "#E5E5E5"}`, background: sel ? "#FDF0F0" : "#FAFAFA", cursor: "pointer" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ width: 20, height: 20, borderRadius: 6, border: `2px solid ${sel ? "#B85252" : "#CCC"}`, background: sel ? "#B85252" : "#FFF", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                {sel && <span style={{ color: "#FFF", fontSize: 12, fontWeight: 700 }}>✓</span>}
              </div>
              <span style={{ fontSize: 14, fontWeight: 700, color: sel ? "#8B2222" : "#333", fontFamily: "system-ui" }}>{p.name}</span>
            </div>
            <p style={{ margin: "6px 0 0 30px", fontSize: 13, color: "#777", fontFamily: "system-ui", lineHeight: 1.55 }}>{p.desc}</p>
          </button>
        ); })}
      </div>
    </div>
  );
}

// ─── Belief Slider ────────────────────────────────────────────────────────────
function BeliefSlider({ value, onChange, label }) {
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
        <span style={Lbl}>{label}</span>
        <span style={{ fontSize: 28, fontWeight: 700, color: "#5B7FC4", fontFamily: "system-ui" }}>{value}<span style={{ fontSize: 14, color: "#AAA" }}>%</span></span>
      </div>
      <input type="range" min={0} max={100} value={value} onChange={e => onChange(+e.target.value)} style={{ width: "100%", accentColor: "#5B7FC4" }} />
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#BBB", fontFamily: "system-ui", marginTop: 4 }}>
        <span>0% — Don't believe it</span><span>100% — Completely certain</span>
      </div>
    </div>
  );
}

// ─── Suggestion Chips ─────────────────────────────────────────────────────────
function SuggestionChips({ suggestions, loading, onLoad, onSelect, situation }) {
  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <span style={Lbl}>AI-suggested stuck points</span>
        <button onClick={onLoad} disabled={loading} style={{ fontSize: 12, padding: "4px 12px", borderRadius: 100, border: "1.5px solid #5B7FC4", background: "#FFF", color: "#5B7FC4", cursor: loading ? "not-allowed" : "pointer", fontFamily: "system-ui", fontWeight: 600 }}>{loading ? "Thinking…" : suggestions.length ? "↺ Refresh" : "Suggest"}</button>
      </div>
      {loading && <div style={{ padding: "12px 14px", background: "#F0F4FD", borderRadius: 10, fontSize: 14, color: "#8896BF", fontFamily: "system-ui" }}>Generating suggestions…</div>}
      {!loading && suggestions.map((s, i) => <button key={i} onClick={() => onSelect(s)} style={{ display: "block", width: "100%", textAlign: "left", padding: "10px 13px", borderRadius: 10, border: "1.5px solid #D6E0F5", background: "#F7F9FF", color: "#2A3A6A", fontSize: 14, fontFamily: "Georgia, serif", lineHeight: 1.5, cursor: "pointer", marginBottom: 7 }}>{s}</button>)}
      {!loading && !suggestions.length && <p style={{ fontSize: 13, color: "#BBB", fontFamily: "system-ui", margin: 0 }}>{situation ? 'Click "Suggest" for ideas.' : "Describe the situation first, then click Suggest."}</p>}
    </div>
  );
}

// ─── Stuck Point Banner ───────────────────────────────────────────────────────
function StuckPointBanner({ text }) {
  if (!text) return null;
  return (
    <div style={{ width: "100%", maxWidth: 600, marginBottom: 12 }}>
      <div style={{ background: "rgba(255,255,255,0.75)", backdropFilter: "blur(4px)", borderLeft: "3px solid #C4973A", borderRadius: "0 10px 10px 0", padding: "9px 14px", display: "flex", gap: 9 }}>
        <span style={{ fontSize: 13, marginTop: 2 }}>📌</span>
        <div>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#C4973A", letterSpacing: "0.1em", textTransform: "uppercase", fontFamily: "system-ui", marginBottom: 1 }}>Working on</div>
          <div style={{ fontSize: 14, color: "#3A2E10", fontFamily: "Georgia, serif", lineHeight: 1.5, fontStyle: "italic" }}>"{text}"</div>
        </div>
      </div>
    </div>
  );
}

// ─── Voice Toolbar ────────────────────────────────────────────────────────────
function VoiceToolbar({ voice, onSpeak, speaking }) {
  const [showPicker, setShowPicker] = useState(false);
  const previewVoice = name => {
    voice.selectVoice(name);
    const v = window.speechSynthesis.getVoices().find(v => v.name === name);
    const utt = new SpeechSynthesisUtterance("Hi, this is what I sound like.");
    if (v) utt.voice = v; utt.rate = 0.92;
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(utt);
  };
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", background: "rgba(255,255,255,0.6)", borderRadius: 12, backdropFilter: "blur(4px)", flexWrap: "wrap" }}>
        <button onClick={onSpeak} style={{ padding: "7px 13px", borderRadius: 100, border: "1.5px solid #AAA", background: speaking ? "#EEF6F3" : "#FFF", color: speaking ? "#4A9B84" : "#666", fontSize: 13, cursor: "pointer", fontFamily: "system-ui", fontWeight: 600 }}>
          {speaking ? "🔊 Speaking…" : "🔊 Read question"}
        </button>
        <button onClick={() => voice.setVoiceOn(v => !v)} style={{ padding: "7px 13px", borderRadius: 100, border: `1.5px solid ${voice.voiceOn ? "#4A9B84" : "#DDD"}`, background: voice.voiceOn ? "#EEF6F3" : "#FFF", color: voice.voiceOn ? "#4A9B84" : "#AAA", fontSize: 13, cursor: "pointer", fontFamily: "system-ui", fontWeight: 600 }}>
          {voice.voiceOn ? "Auto ✓" : "Auto off"}
        </button>
        <button onClick={() => setShowPicker(p => !p)} style={{ padding: "7px 13px", borderRadius: 100, border: `1.5px solid ${showPicker ? "#5B7FC4" : "#DDD"}`, background: showPicker ? "#EEF2F9" : "#FFF", color: showPicker ? "#5B7FC4" : "#888", fontSize: 13, cursor: "pointer", fontFamily: "system-ui", fontWeight: 600 }}>
          🎙 {voice.selectedVoiceName ? voice.selectedVoiceName.split(" ")[0] : "Voice"}
        </button>
      </div>
      {showPicker && (
        <div style={{ background: "#FFF", border: "1px solid #E5EAF4", borderRadius: 12, padding: "14px 16px", marginTop: 6, boxShadow: "0 4px 20px rgba(0,0,0,0.08)" }}>
          <span style={Lbl}>Choose a voice — tap to preview</span>
          {voice.availableVoices.length === 0 && <p style={{ fontSize: 13, color: "#BBB", fontFamily: "system-ui", margin: 0 }}>No voices loaded yet — try tapping Read question first.</p>}
          <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 240, overflowY: "auto" }}>
            {voice.availableVoices.map(v => { const sel = v.name === voice.selectedVoiceName; return (
              <button key={v.name} onClick={() => previewVoice(v.name)} style={{ textAlign: "left", padding: "10px 13px", borderRadius: 10, border: `1.5px solid ${sel ? "#5B7FC4" : "#EEE"}`, background: sel ? "#EEF2F9" : "#FAFAFA", cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: sel ? 700 : 500, color: sel ? "#3A5FA0" : "#333", fontFamily: "system-ui" }}>{v.name}</div>
                  <div style={{ fontSize: 11, color: "#AAA", fontFamily: "system-ui", marginTop: 1 }}>{v.lang}{v.localService ? " · on-device" : " · network"}</div>
                </div>
                {sel && <span style={{ fontSize: 16 }}>✓</span>}
              </button>
            ); })}
          </div>
          <p style={{ fontSize: 12, color: "#BBB", fontFamily: "system-ui", margin: "10px 0 0", lineHeight: 1.5 }}>On-device voices work offline and sound better. Your choice is saved automatically.</p>
        </div>
      )}
    </div>
  );
}

// ─── Capture Panel ────────────────────────────────────────────────────────────
function CapturePanel({ isOpen, onClose, captured, onAdd, situation }) {
  const [text, setText] = useState("");
  const [sug, setSug] = useState([]);
  const [loading, setLoading] = useState(false);
  const load = async () => { setLoading(true); try { setSug(await fetchSuggestions(situation, captured)); } catch { setSug([]); } setLoading(false); };
  if (!isOpen) return null;
  return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.25)", zIndex: 200, backdropFilter: "blur(2px)" }} />
      <div style={{ position: "fixed", right: 0, top: 0, bottom: 0, width: 320, background: "#FFF", zIndex: 201, boxShadow: "-6px 0 36px rgba(0,0,0,0.12)", display: "flex", flexDirection: "column", padding: "24px 20px", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontFamily: "Georgia, serif" }}>Capture a Stuck Point</h3>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 20, cursor: "pointer", color: "#AAA" }}>✕</button>
        </div>
        <p style={{ fontSize: 12, color: "#999", lineHeight: 1.6, margin: "0 0 14px", fontFamily: "system-ui" }}>New stuck points that surface as you work — save here for future worksheets.</p>
        <textarea rows={3} value={text} onChange={e => setText(e.target.value)} placeholder={'"I always push people away."'} style={{ width: "100%", boxSizing: "border-box", border: "1.5px solid #DDD", borderRadius: 10, padding: "10px 12px", fontSize: 14, fontFamily: "Georgia, serif", resize: "none", marginBottom: 8, color: "#333", outline: "none" }} />
        <button onClick={() => { if (text.trim()) { onAdd(text.trim()); setText(""); } }} disabled={!text.trim()} style={{ width: "100%", padding: "10px", borderRadius: 8, border: "none", background: text.trim() ? "#5B7FC4" : "#DDD", color: "#FFF", fontSize: 14, cursor: text.trim() ? "pointer" : "not-allowed", fontFamily: "system-ui", fontWeight: 700, marginBottom: 20 }}>Capture</button>
        <SuggestionChips suggestions={sug} loading={loading} situation={situation} onLoad={load} onSelect={s => { onAdd(s); setSug(prev => prev.filter(x => x !== s)); }} />
        {captured.length > 0 && <div style={{ marginTop: 20 }}><span style={Lbl}>Saved ({captured.length})</span>{captured.map((sp, i) => <div key={i} style={{ background: "#F8F8FF", border: "1px solid #DDE2F5", borderRadius: 10, padding: "10px 12px", marginBottom: 8, fontSize: 14, fontFamily: "Georgia, serif", color: "#333" }}>{sp}</div>)}</div>}
      </div>
    </>
  );
}

// ─── Worksheet Screen ─────────────────────────────────────────────────────────
function WorksheetScreen({ initialStuckPoint, initialSituation, logEntry, draftId, initialStep, initialAnswers, initialEmotionData, initialBeliefRating, initialReBeliefRating, initialPatterns, initialCaptured, onComplete, onSaveDraft, onBack }) {
  const [step, setStep] = useState(initialStep ?? 0);
  const [answers, setAnswers] = useState(initialAnswers || {
    ...(initialStuckPoint ? { stuck_point: initialStuckPoint } : {}),
    ...(initialSituation  ? { situation:   initialSituation  } : {}),
  });
  const [emotionData, setEmotionData] = useState(initialEmotionData || {});
  const [beliefRating, setBeliefRating] = useState(initialBeliefRating ?? 50);
  const [reBeliefRating, setReBeliefRating] = useState(initialReBeliefRating ?? 50);
  const [patterns, setPatterns] = useState(initialPatterns || []);
  const [captured, setCaptured] = useState(initialCaptured || []);
  const [panelOpen, setPanelOpen] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [loadingSug, setLoadingSug] = useState(false);
  const [transcript, setTranscript] = useState("");

  const voice = useVoice();
  const cur = STEPS[step];
  const sec = SEC[cur?.section] || { bg: "#EEF6F3", accent: "#4A9B84", label: "" };
  const progress = (step / STEPS.length) * 100;
  const stuckPoint = answers.stuck_point?.trim() || "";

  useEffect(() => {
    if (voice.voiceOn && cur) {
      const t = setTimeout(() => voice.speak(`Section ${cur.section}. ${cur.question} ${cur.speakHint || ""}`), 400);
      return () => clearTimeout(t);
    }
  }, [step]); // eslint-disable-line

  const loadSug = useCallback(async () => {
    setLoadingSug(true);
    try { setSuggestions(await fetchSuggestions(answers.situation, captured)); } catch { setSuggestions([]); }
    setLoadingSug(false);
  }, [answers.situation, captured]);

  const toggleEmotion = (sid, em) => setEmotionData(prev => {
    const list = prev[sid] || [];
    return { ...prev, [sid]: list.some(e => e.name === em.name) ? list.filter(e => e.name !== em.name) : [...list, em] };
  });
  const rateEmotion = (sid, name, intensity) => setEmotionData(prev => ({ ...prev, [sid]: (prev[sid] || []).map(e => e.name === name ? { ...e, intensity } : e) }));

  const handleTextMic = () => {
    if (voice.listening) { voice.stopListening(); return; }
    voice.listen(t => {
      setTranscript(t);
      setAnswers(prev => ({ ...prev, [cur.id]: (prev[cur.id] ? prev[cur.id] + " " : "") + t }));
    });
  };

  const handleBeliefMic = setter => {
    if (voice.listening) { voice.stopListening(); return; }
    voice.listen(t => {
      setTranscript(t);
      const n = parseInt(t.match(/\d+/)?.[0]);
      if (!isNaN(n) && n >= 0 && n <= 100) setter(n);
    });
  };

  const canContinue = (() => {
    if (cur?.type === "emotions") return (emotionData[cur.id] || []).length > 0;
    if (cur?.type === "patterns" || cur?.type === "re_belief") return true;
    if (cur?.type === "stuck_point") return (answers.stuck_point || "").trim().length > 0;
    return (answers[cur?.id] || "").trim().length > 0;
  })();

  const goNext = () => {
    voice.stopSpeaking(); voice.stopListening(); setTranscript("");
    if (step < STEPS.length - 1) setStep(s => s + 1);
    else onComplete({ answers, emotionData, beliefRating, reBeliefRating, patterns, captured, logEntry, draftId });
  };

  const goBack = () => {
    voice.stopSpeaking(); voice.stopListening(); setTranscript("");
    if (step === 0) onBack(); else setStep(s => s - 1);
  };

  return (
    <div style={{ minHeight: "100vh", background: sec.bg, transition: "background 0.4s", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "28px 16px 100px", boxSizing: "border-box", fontFamily: "Georgia, serif" }}>
      <div style={{ position: "fixed", top: 0, left: 0, right: 0, height: 3, background: "#E0E0E0", zIndex: 100 }}>
        <div style={{ height: "100%", width: `${progress}%`, background: sec.accent, borderRadius: "0 2px 2px 0", transition: "width 0.4s, background 0.4s" }} />
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", maxWidth: 600, marginBottom: 10, fontFamily: "system-ui" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 800, color: sec.accent, background: sec.accent + "18", borderRadius: 6, padding: "2px 8px" }}>{cur.section}</span>
          <span style={{ fontSize: 12, fontWeight: 700, color: sec.accent, letterSpacing: "0.08em", textTransform: "uppercase" }}>{sec.label}</span>
        </div>
        <span style={{ fontSize: 12, color: "#AAA" }}>{step + 1} / {STEPS.length}</span>
      </div>

      {stuckPoint && !["A", "B", "C"].includes(cur.section) && <StuckPointBanner text={stuckPoint} />}

      <div style={{ width: "100%", maxWidth: 600 }}>
        <VoiceToolbar voice={voice} onSpeak={() => { voice.stopSpeaking(); voice.speak(`${cur.question} ${cur.speakHint || ""}`); }} speaking={voice.speaking} />
      </div>

      <div style={{ background: "#FFF", borderRadius: 18, padding: "28px 22px 22px", maxWidth: 600, width: "100%", boxShadow: "0 4px 28px rgba(0,0,0,0.07)" }}>
        <h2 style={{ fontSize: 19, lineHeight: 1.45, color: "#1A1A1A", margin: "0 0 12px", fontWeight: 600 }}>{cur.question}</h2>
        <div style={{ background: "#F7F9FC", border: "1px solid #E5EAF4", borderRadius: 10, padding: "12px 14px", marginBottom: 12 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#9BA3BE", letterSpacing: "0.1em", textTransform: "uppercase", fontFamily: "system-ui", marginBottom: 3 }}>What you're doing here</div>
          <p style={{ fontSize: 13, color: "#555", lineHeight: 1.7, margin: 0, fontFamily: "system-ui" }}>{cur.description}</p>
        </div>
        {cur.hint && <p style={{ fontSize: 13, color: "#999", lineHeight: 1.6, margin: "0 0 12px", fontFamily: "system-ui" }}>💡 {cur.hint}</p>}

        {cur.type === "textarea" && (
          <div>
            <textarea key={cur.id} rows={5} placeholder={cur.placeholder} value={answers[cur.id] || ""}
              onChange={e => setAnswers(prev => ({ ...prev, [cur.id]: e.target.value }))}
              style={{ width: "100%", boxSizing: "border-box", border: `1.5px solid ${sec.accent}44`, borderRadius: 10, padding: "12px 14px", fontSize: 15, fontFamily: "Georgia, serif", lineHeight: 1.7, color: "#333", resize: "vertical", background: "#FAFAFA", outline: "none", marginBottom: 10 }}
              onFocus={e => (e.target.style.borderColor = sec.accent)}
              onBlur={e => (e.target.style.borderColor = sec.accent + "44")} />
            <MicBtn onPress={handleTextMic} listening={voice.listening} accent={sec.accent} label="Speak your answer" />
            <Transcript text={transcript} />
          </div>
        )}

        {cur.type === "stuck_point" && (
          <div>
            <textarea key="sp" rows={4} placeholder={cur.placeholder} value={answers.stuck_point || ""}
              onChange={e => setAnswers(prev => ({ ...prev, stuck_point: e.target.value }))}
              style={{ width: "100%", boxSizing: "border-box", border: `1.5px solid ${sec.accent}44`, borderRadius: 10, padding: "12px 14px", fontSize: 15, fontFamily: "Georgia, serif", lineHeight: 1.7, color: "#333", resize: "vertical", background: "#FAFAFA", outline: "none", marginBottom: 10 }}
              onFocus={e => (e.target.style.borderColor = sec.accent)}
              onBlur={e => (e.target.style.borderColor = sec.accent + "44")} />
            <MicBtn onPress={handleTextMic} listening={voice.listening} accent={sec.accent} label="Speak your stuck point" />
            <Transcript text={transcript} />
            <div style={{ marginTop: 18 }}>
              <BeliefSlider value={beliefRating} onChange={setBeliefRating} label="How strongly do you believe this right now?" />
            </div>
            <SuggestionChips suggestions={suggestions} loading={loadingSug} situation={answers.situation} onLoad={loadSug} onSelect={s => setAnswers(prev => ({ ...prev, stuck_point: s }))} />
          </div>
        )}

        {cur.type === "emotions" && (
          <EmotionPicker selected={emotionData[cur.id] || []} onToggle={em => toggleEmotion(cur.id, em)} onRate={(n, v) => rateEmotion(cur.id, n, v)} previous={cur.id === "re_emotions" ? (emotionData["emotions"] || []) : []} voice={voice} />
        )}

        {cur.type === "patterns" && (
          <PatternsPicker selected={patterns} onToggle={p => setPatterns(prev => prev.includes(p) ? prev.filter(x => x !== p) : [...prev, p])} voice={voice} />
        )}

        {cur.type === "re_belief" && (
          <div>
            <div style={{ background: "#F7F9FC", borderRadius: 10, padding: "12px 14px", marginBottom: 18, fontSize: 14, color: "#555", fontStyle: "italic", lineHeight: 1.5 }}>
              "{stuckPoint || "your original stuck point"}"
              <div style={{ marginTop: 6, fontFamily: "system-ui", fontSize: 12, color: "#AAA", fontStyle: "normal" }}>Initial belief rating: {beliefRating}%</div>
            </div>
            <BeliefSlider value={reBeliefRating} onChange={setReBeliefRating} label="How strongly do you believe this now?" />
            <div style={{ marginTop: 12 }}>
              <MicBtn onPress={() => handleBeliefMic(setReBeliefRating)} listening={voice.listening} accent="#5B7FC4" label="Say a number 0–100" />
              <Transcript text={transcript} />
            </div>
            {reBeliefRating < beliefRating && <div style={{ marginTop: 14, padding: "10px 14px", background: "#EEF6F3", borderRadius: 10, fontSize: 13, color: "#3D8B72", fontFamily: "system-ui" }}>↓ Belief dropped {beliefRating - reBeliefRating} points. That's meaningful.</div>}
            {reBeliefRating >= beliefRating && <div style={{ marginTop: 14, padding: "10px 14px", background: "#FDF6EE", borderRadius: 10, fontSize: 13, color: "#8A5A20", fontFamily: "system-ui" }}>Beliefs don't always shift on the first pass. The work you've done still matters.</div>}
          </div>
        )}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", maxWidth: 600, marginTop: 16 }}>
        <button onClick={goBack} style={{ background: "transparent", border: "none", color: "#AAA", fontSize: 14, cursor: "pointer", fontFamily: "system-ui", padding: "10px 0" }}>← {step === 0 ? "Home" : "Back"}</button>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <button onClick={() => onSaveDraft({ step, answers, emotionData, beliefRating, reBeliefRating, patterns, captured, logEntry, draftId })}
            style={{ background: "transparent", border: "1.5px solid #DDD", borderRadius: 100, color: "#888", fontSize: 13, cursor: "pointer", fontFamily: "system-ui", padding: "9px 16px", fontWeight: 600 }}>
            Save & exit
          </button>
          <button onClick={goNext} disabled={!canContinue} style={{ background: canContinue ? sec.accent : "#CCC", color: "#FFF", border: "none", borderRadius: 100, padding: "12px 28px", fontSize: 15, fontFamily: "system-ui", fontWeight: 700, cursor: canContinue ? "pointer" : "not-allowed", transition: "background 0.3s" }}>
            {step === STEPS.length - 1 ? "Finish ✦" : "Continue →"}
          </button>
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, marginTop: 20 }}>
        {UNIQUE_SECS.map(sId => {
          const stepsIn = STEPS.filter(s => secGroup(s) === sId);
          const start = STEPS.findIndex(s => secGroup(s) === sId);
          const isActive = step >= start && step < start + stepsIn.length;
          const isPast = step >= start + stepsIn.length;
          const c = SEC[sId] || SEC["D1"];
          return <div key={sId} title={`Section ${sId}`} style={{ width: isActive ? 20 : 8, height: 8, borderRadius: 4, background: isPast || isActive ? c.accent : "#DDD", opacity: isActive ? 1 : isPast ? 0.45 : 0.3, transition: "all 0.3s" }} />;
        })}
      </div>

      <button onClick={() => setPanelOpen(true)} style={{ position: "fixed", bottom: 26, right: 20, background: "#5170B8", color: "#FFF", border: "none", borderRadius: 100, padding: "11px 18px", fontSize: 14, cursor: "pointer", fontFamily: "system-ui", fontWeight: 700, boxShadow: "0 4px 20px rgba(81,112,184,0.4)", display: "flex", alignItems: "center", gap: 6, zIndex: 150 }}>
        ＋ Stuck Point {captured.length > 0 && <span style={{ background: "#FFF", color: "#5170B8", borderRadius: "50%", width: 17, height: 17, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800 }}>{captured.length}</span>}
      </button>
      <CapturePanel isOpen={panelOpen} onClose={() => setPanelOpen(false)} captured={captured} situation={answers.situation} onAdd={sp => setCaptured(prev => [...prev, sp])} />
    </div>
  );
}

// ─── Summary helpers ──────────────────────────────────────────────────────────
function buildSummaryRows(ws) {
  const fmtEm = sid => (ws.emotionData?.[sid] || []).map(e => `${e.name} (${e.intensity}%)`).join(", ");
  return [
    { section: "A",   label: "Situation",           value: ws.answers?.situation },
    { section: "B",   label: "Stuck Point",          value: ws.answers?.stuck_point ? `${ws.answers.stuck_point}\nInitial belief: ${ws.beliefRating ?? "—"}%` : null },
    { section: "C",   label: "Emotions",             value: fmtEm("emotions") },
    { section: "D1",  label: "Evidence For",         value: ws.answers?.evidence_for },
    { section: "D2",  label: "Evidence Against",     value: ws.answers?.evidence_against },
    { section: "D3",  label: "Habit or Fact?",       value: ws.answers?.habit_or_fact },
    { section: "D4",  label: "Not All Info?",        value: ws.answers?.not_all_info },
    { section: "D5",  label: "All-or-None?",         value: ws.answers?.all_or_none },
    { section: "D6",  label: "Extreme/Exaggerated?", value: ws.answers?.extreme_exaggerated },
    { section: "D7",  label: "One Piece?",           value: ws.answers?.one_piece },
    { section: "D8",  label: "Source Dependable?",   value: ws.answers?.source_dependable },
    { section: "D9",  label: "Possible vs Likely?",  value: ws.answers?.possible_vs_likely },
    { section: "D10", label: "Feelings or Facts?",   value: ws.answers?.feelings_or_facts },
    { section: "D11", label: "Unrelated Parts?",     value: ws.answers?.unrelated_parts },
    { section: "E",   label: "Patterns",             value: ws.patterns?.join(", ") },
    { section: "F",   label: "Alternative Thought",  value: ws.answers?.alternative_thought },
    { section: "G",   label: "Re-Rate Belief",       value: ws.reBeliefRating != null ? `${ws.reBeliefRating}% (was ${ws.beliefRating}%)` : null },
    { section: "H",   label: "Emotions (re-rated)",  value: fmtEm("re_emotions") },
  ];
}

function SummaryRow({ row }) {
  const c = SEC[row.section] || { accent: "#888" };
  return (
    <div style={{ borderLeft: `3px solid ${c.accent}`, paddingLeft: 13 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 3 }}>
        <span style={{ fontSize: 10, fontWeight: 800, color: c.accent, background: c.accent + "18", borderRadius: 4, padding: "1px 6px", fontFamily: "system-ui" }}>{row.section}</span>
        <span style={{ fontSize: 11, fontWeight: 700, color: "#AAA", letterSpacing: "0.08em", textTransform: "uppercase", fontFamily: "system-ui" }}>{row.label}</span>
      </div>
      <div style={{ fontSize: 14, color: row.value ? "#1A1A1A" : "#CCC", lineHeight: 1.6, fontFamily: "Georgia, serif", whiteSpace: "pre-wrap", fontStyle: row.value ? "normal" : "italic" }}>{row.value || "Not answered"}</div>
    </div>
  );
}

// ─── Completion Screen ────────────────────────────────────────────────────────
function CompletionScreen({ ws, onNewWorksheet, onHome }) {
  const [shared, setShared] = useState(false);
  const rows = buildSummaryRows(ws);
  const share = async () => {
    const text = rows.map(r => `${r.section}. ${r.label}\n${r.value || "(blank)"}`).join("\n\n---\n\n");
    if (navigator.share) { try { await navigator.share({ title: "CPT Worksheet", text }); } catch {} }
    else { try { await navigator.clipboard.writeText(text); } catch {} }
    setShared(true); setTimeout(() => setShared(false), 2500);
  };
  return (
    <div style={{ minHeight: "100vh", background: "#F3F4F8", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "36px 16px 60px", fontFamily: "Georgia, serif", boxSizing: "border-box" }}>
      <div style={{ maxWidth: 640, width: "100%", background: "#FFF", borderRadius: 20, padding: "36px 24px", boxShadow: "0 4px 40px rgba(0,0,0,0.08)" }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div style={{ fontSize: 32, color: "#4A9B84", marginBottom: 8 }}>✦</div>
          <h1 style={{ fontSize: 22, margin: "0 0 6px", color: "#1A1A1A" }}>Worksheet Complete</h1>
          {ws.beliefRating != null && ws.reBeliefRating != null && (
            <p style={{ fontSize: 14, color: ws.reBeliefRating < ws.beliefRating ? "#3D8B72" : "#888", fontFamily: "system-ui", margin: "4px 0 0" }}>Belief: {ws.beliefRating}% → {ws.reBeliefRating}%</p>
          )}
        </div>
        <div style={{ display: "flex", gap: 10, marginBottom: 24, flexWrap: "wrap" }}>
          <button onClick={onHome} style={{ flex: 1, minWidth: 100, padding: "10px", borderRadius: 100, border: "1.5px solid #DDD", background: "#FFF", color: "#555", fontSize: 13, cursor: "pointer", fontFamily: "system-ui" }}>← Home</button>
          <button onClick={share} style={{ flex: 1, minWidth: 100, padding: "10px", borderRadius: 100, border: `1.5px solid ${shared ? "#4A9B84" : "#DDD"}`, background: shared ? "#EEF6F3" : "#FFF", color: shared ? "#3D8B72" : "#555", fontSize: 13, cursor: "pointer", fontFamily: "system-ui", fontWeight: 600 }}>
            {shared ? "✓ Shared" : "⬆ Share / Notes"}
          </button>
        </div>
        {ws.captured?.length > 0 && (
          <div style={{ background: "#EEF2F9", borderRadius: 12, padding: "16px", marginBottom: 22 }}>
            <span style={Lbl}>Captured Stuck Points</span>
            {ws.captured.map((sp, i) => (
              <div key={i} style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                <div style={{ flex: 1, fontSize: 14, fontFamily: "Georgia, serif", color: "#333", lineHeight: 1.5, background: "#FFF", borderRadius: 8, padding: "9px 12px", border: "1px solid #DDE2F5" }}>{sp}</div>
                <button onClick={() => onNewWorksheet(sp)} style={{ flexShrink: 0, padding: "8px 11px", borderRadius: 8, border: "none", background: "#5170B8", color: "#FFF", fontSize: 12, cursor: "pointer", fontFamily: "system-ui", fontWeight: 700 }}>New →</button>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>{rows.map((r, i) => <SummaryRow key={i} row={r} />)}</div>
      </div>
    </div>
  );
}

// ─── History Screen ───────────────────────────────────────────────────────────
function HistoryScreen({ onBack, onView }) {
  const [list, setList] = useState(null);
  useEffect(() => { db.get("worksheets").then(ws => setList(ws || [])); }, []);
  return (
    <div style={{ minHeight: "100vh", background: "#F3F4F8", padding: "32px 16px 60px", boxSizing: "border-box", fontFamily: "Georgia, serif" }}>
      <div style={{ maxWidth: 600, margin: "0 auto" }}>
        <button onClick={onBack} style={{ background: "none", border: "none", color: "#5B7FC4", fontSize: 14, cursor: "pointer", fontFamily: "system-ui", fontWeight: 600 }}>← Home</button>
        <h2 style={{ fontSize: 22, margin: "16px 0 20px", color: "#1A1A1A" }}>All Worksheets</h2>
        {list === null && <div style={{ color: "#BBB", fontFamily: "system-ui" }}>Loading…</div>}
        {list?.length === 0 && <div style={{ color: "#BBB", fontFamily: "system-ui", textAlign: "center", padding: "40px 0" }}>No worksheets yet.</div>}
        {list?.slice().reverse().map(ws => (
          <button key={ws.id} onClick={() => onView(ws.id)} style={{ display: "block", width: "100%", textAlign: "left", background: "#FFF", border: "1px solid #EEE", borderRadius: 12, padding: "16px", marginBottom: 10, cursor: "pointer" }}>
            <div style={{ fontSize: 11, color: "#BBB", fontFamily: "system-ui", marginBottom: 3 }}>{fmtDate(ws.date)}</div>
            <div style={{ fontSize: 15, color: "#1A1A1A", lineHeight: 1.4 }}>"{ws.stuckPoint}"</div>
            {ws.beliefBefore != null && <div style={{ fontSize: 12, color: ws.beliefAfter < ws.beliefBefore ? "#3D8B72" : "#888", fontFamily: "system-ui", marginTop: 4 }}>{ws.beliefBefore}% → {ws.beliefAfter}%</div>}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Worksheet Detail ─────────────────────────────────────────────────────────
function WorksheetDetail({ ws, onBack }) {
  const rows = buildSummaryRows(ws);
  return (
    <div style={{ minHeight: "100vh", background: "#F3F4F8", padding: "32px 16px 60px", boxSizing: "border-box", fontFamily: "Georgia, serif" }}>
      <div style={{ maxWidth: 600, margin: "0 auto" }}>
        <button onClick={onBack} style={{ background: "none", border: "none", color: "#5B7FC4", fontSize: 14, cursor: "pointer", fontFamily: "system-ui", fontWeight: 600 }}>← All Worksheets</button>
        <div style={{ marginBottom: 22, marginTop: 16 }}>
          <div style={{ fontSize: 12, color: "#AAA", fontFamily: "system-ui", marginBottom: 4 }}>{fmtDate(ws.date)}</div>
          <h2 style={{ margin: 0, fontSize: 20, color: "#1A1A1A", lineHeight: 1.4 }}>"{ws.stuckPoint}"</h2>
          {ws.beliefRating != null && ws.reBeliefRating != null && <div style={{ fontSize: 13, color: ws.reBeliefRating < ws.beliefRating ? "#3D8B72" : "#888", fontFamily: "system-ui", marginTop: 5 }}>Belief: {ws.beliefRating}% → {ws.reBeliefRating}%</div>}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>{rows.map((r, i) => <SummaryRow key={i} row={r} />)}</div>
      </div>
    </div>
  );
}

// ─── Stuck Point Log ──────────────────────────────────────────────────────────
function StuckPointLog({ onBack, onStartWorksheet }) {
  const [log, setLog] = useState(null);
  const [text, setText] = useState("");
  const [sug, setSug] = useState([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => { db.get("stuck-points").then(pts => setLog(pts || [])); }, []);
  const save = async updated => { setLog(updated); await db.set("stuck-points", updated); };
  const add = async t => { const trimmed = t.trim(); if (!trimmed) return; await save([...(log || []), { id: uid(), text: trimmed, addedDate: new Date().toISOString(), worksheetCount: 0 }]); setText(""); setSug(prev => prev.filter(s => s !== t)); };
  const del = async id => save(log.filter(p => p.id !== id));
  const loadSug = async () => { setLoading(true); try { setSug(await fetchSuggestions("", (log || []).map(p => p.text))); } catch { setSug([]); } setLoading(false); };
  return (
    <div style={{ minHeight: "100vh", background: "#F3F4F8", padding: "32px 16px 60px", boxSizing: "border-box", fontFamily: "Georgia, serif" }}>
      <div style={{ maxWidth: 600, margin: "0 auto" }}>
        <button onClick={onBack} style={{ background: "none", border: "none", color: "#5B7FC4", fontSize: 14, cursor: "pointer", fontFamily: "system-ui", fontWeight: 600 }}>← Home</button>
        <h2 style={{ fontSize: 22, margin: "16px 0 4px", color: "#1A1A1A" }}>Stuck Point Log</h2>
        <p style={{ fontSize: 13, color: "#888", fontFamily: "system-ui", lineHeight: 1.6, margin: "0 0 22px" }}>Your running list of stuck points to work through.</p>
        <div style={{ background: "#FFF", borderRadius: 14, padding: "18px", marginBottom: 20 }}>
          <span style={Lbl}>Add a stuck point</span>
          <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
            <input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === "Enter" && add(text)} placeholder={'"I don\'t deserve good things."'} style={{ flex: 1, border: "1.5px solid #DDD", borderRadius: 8, padding: "9px 12px", fontSize: 14, fontFamily: "Georgia, serif", color: "#333", outline: "none" }} />
            <button onClick={() => add(text)} disabled={!text.trim()} style={{ padding: "9px 14px", borderRadius: 8, border: "none", background: text.trim() ? "#5B7FC4" : "#DDD", color: "#FFF", fontSize: 14, cursor: text.trim() ? "pointer" : "not-allowed", fontFamily: "system-ui", fontWeight: 700 }}>Add</button>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <span style={Lbl}>Or get suggestions</span>
            <button onClick={loadSug} disabled={loading} style={{ fontSize: 12, padding: "3px 10px", borderRadius: 100, border: "1.5px solid #5B7FC4", background: "#FFF", color: "#5B7FC4", cursor: loading ? "not-allowed" : "pointer", fontFamily: "system-ui", fontWeight: 600 }}>{loading ? "Thinking…" : sug.length ? "↺ Refresh" : "Suggest"}</button>
          </div>
          {sug.map((s, i) => <button key={i} onClick={() => add(s)} style={{ display: "block", width: "100%", textAlign: "left", padding: "9px 12px", borderRadius: 9, border: "1.5px solid #D6E0F5", background: "#F7F9FF", color: "#2A3A6A", fontSize: 14, fontFamily: "Georgia, serif", lineHeight: 1.45, cursor: "pointer", marginBottom: 6 }}>+ {s}</button>)}
        </div>
        {log === null && <div style={{ color: "#BBB", fontFamily: "system-ui" }}>Loading…</div>}
        {log?.length === 0 && <div style={{ color: "#BBB", fontFamily: "system-ui", textAlign: "center", padding: "30px 0" }}>No stuck points yet.</div>}
        {log?.slice().reverse().map(pt => (
          <div key={pt.id} style={{ background: "#FFF", border: "1px solid #EEE", borderRadius: 12, padding: "14px 16px", marginBottom: 10 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, color: "#1A1A1A", lineHeight: 1.5, marginBottom: 5 }}>"{pt.text}"</div>
                <div style={{ fontSize: 12, color: "#BBB", fontFamily: "system-ui" }}>
                  Added {fmtDate(pt.addedDate)}
                  {pt.worksheetCount > 0 ? <span style={{ color: "#4A9B84", marginLeft: 10 }}>✓ {pt.worksheetCount} worksheet{pt.worksheetCount > 1 ? "s" : ""}</span> : <span style={{ color: "#E09A3A", marginLeft: 10 }}>● Not yet worked</span>}
                </div>
                {pt.situationIds?.length > 0 && (
                  <div style={{ fontSize: 11, color: "#C4973A", fontFamily: "system-ui", marginTop: 4 }}>
                    📌 Linked to {pt.situationIds.length} situation{pt.situationIds.length > 1 ? "s" : ""}
                  </div>
                )}
              </div>
              <button onClick={() => del(pt.id)} style={{ background: "none", border: "none", color: "#DDD", cursor: "pointer", fontSize: 16 }} onMouseEnter={e => e.currentTarget.style.color = "#B85252"} onMouseLeave={e => e.currentTarget.style.color = "#DDD"}>✕</button>
            </div>
            <button onClick={() => onStartWorksheet(pt)} style={{ marginTop: 10, padding: "7px 14px", borderRadius: 100, border: "1.5px solid #5B7FC4", background: "#FFF", color: "#5B7FC4", fontSize: 13, cursor: "pointer", fontFamily: "system-ui", fontWeight: 600 }}>Start worksheet →</button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Home Screen ──────────────────────────────────────────────────────────────
function HomeScreen({ onNew, onHistory, onLog, onAddStuckPoint, onAddSituation, onStartFromSituation, onStartFromSituationAndSP, onDeleteSituation, onResumeDraft, onDiscardDraft, recent, spCount, recentStuckPoints, situations, drafts, allStuckPoints }) {
  const [spText, setSpText] = useState("");
  const [sitText, setSitText] = useState("");
  const [sitSPInputId, setSitSPInputId] = useState(null);
  const [sitSPText, setSitSPText] = useState("");

  const handleAddSP  = () => { const t = spText.trim();  if (!t) return; onAddStuckPoint(t, null);  setSpText(""); };
  const handleAddSit = () => { const t = sitText.trim(); if (!t) return; onAddSituation(t); setSitText(""); };
  const handleAddSPFromSit = (sitId) => {
    const t = sitSPText.trim(); if (!t) return;
    onAddStuckPoint(t, sitId); setSitSPText(""); setSitSPInputId(null);
  };

  return (
    <div style={{ minHeight: "100vh", background: "#F3F4F8", display: "flex", flexDirection: "column", alignItems: "center", padding: "48px 16px 60px", fontFamily: "Georgia, serif", boxSizing: "border-box" }}>
      <div style={{ maxWidth: 520, width: "100%" }}>
        <div style={{ marginBottom: 32 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#4A9B84", letterSpacing: "0.12em", textTransform: "uppercase", fontFamily: "system-ui", marginBottom: 8 }}>Cognitive Processing Therapy</div>
          <h1 style={{ fontSize: 26, margin: "0 0 6px", color: "#1A1A1A", lineHeight: 1.2 }}>Challenging Beliefs</h1>
          <p style={{ fontSize: 13, color: "#888", fontFamily: "system-ui", margin: 0 }}>Handout 8.1 — with voice support 🎙</p>
        </div>

        <button onClick={() => onNew(null, null)} style={{ width: "100%", padding: "16px", borderRadius: 14, border: "none", background: "#4A9B84", color: "#FFF", fontSize: 17, cursor: "pointer", fontFamily: "Georgia, serif", fontWeight: 600, marginBottom: 20, boxShadow: "0 4px 20px rgba(74,155,132,0.3)" }}>
          + Start New Worksheet
        </button>

        {/* Drafts */}
        {drafts.length > 0 && (
          <div style={{ background: "#FFF", borderRadius: 16, padding: "18px", marginBottom: 14, boxShadow: "0 2px 12px rgba(0,0,0,0.05)", border: "1.5px solid #E8EFF9" }}>
            <div style={{ marginBottom: 12 }}>
              <h3 style={{ margin: "0 0 2px", fontSize: 16, color: "#1A1A1A" }}>In Progress</h3>
              <p style={{ margin: 0, fontSize: 12, color: "#AAA", fontFamily: "system-ui" }}>Pick up where you left off</p>
            </div>
            {drafts.map(d => (
              <div key={d.id} style={{ background: "#F4F7FD", border: "1px solid #D6E0F5", borderRadius: 10, padding: "12px 14px", marginBottom: 8 }}>
                <div style={{ fontSize: 14, color: "#1A1A1A", fontFamily: "Georgia, serif", lineHeight: 1.4, marginBottom: 3 }}>
                  {d.answers?.stuck_point ? `"${d.answers.stuck_point}"` : d.answers?.situation ? d.answers.situation : "Untitled worksheet"}
                </div>
                <div style={{ fontSize: 11, color: "#AAA", fontFamily: "system-ui", marginBottom: 10 }}>
                  Saved {fmtDate(d.savedAt)} · Step {d.step + 1} of {STEPS.length}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={() => onResumeDraft(d)}
                    style={{ flex: 1, padding: "7px 12px", borderRadius: 100, border: "none", background: "#5B7FC4", color: "#FFF", fontSize: 13, cursor: "pointer", fontFamily: "system-ui", fontWeight: 700 }}>
                    Continue →
                  </button>
                  <button onClick={() => onDiscardDraft(d.id)}
                    style={{ padding: "7px 12px", borderRadius: 100, border: "1.5px solid #EEE", background: "#FFF", color: "#BBB", fontSize: 13, cursor: "pointer", fontFamily: "system-ui" }}>
                    Discard
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Situations */}
        <div style={{ background: "#FFF", borderRadius: 16, padding: "18px", marginBottom: 14, boxShadow: "0 2px 12px rgba(0,0,0,0.05)" }}>
          <div style={{ marginBottom: 12 }}>
            <h3 style={{ margin: "0 0 2px", fontSize: 16, color: "#1A1A1A" }}>Situations</h3>
            <p style={{ margin: 0, fontSize: 12, color: "#AAA", fontFamily: "system-ui" }}>Jot down an event to work through later</p>
          </div>
          <div style={{ display: "flex", gap: 8, marginBottom: situations.length ? 14 : 0 }}>
            <input value={sitText} onChange={e => setSitText(e.target.value)} onKeyDown={e => e.key === "Enter" && handleAddSit()}
              placeholder="e.g., Argument with my sister on Sunday"
              style={{ flex: 1, border: "1.5px solid #DDD", borderRadius: 10, padding: "10px 12px", fontSize: 14, fontFamily: "Georgia, serif", color: "#333", outline: "none", background: "#FAFAFA" }}
              onFocus={e => e.target.style.borderColor = "#B87830"}
              onBlur={e => e.target.style.borderColor = "#DDD"} />
            <button onClick={handleAddSit} disabled={!sitText.trim()}
              style={{ padding: "10px 14px", borderRadius: 10, border: "none", background: sitText.trim() ? "#B87830" : "#DDD", color: "#FFF", fontSize: 14, cursor: sitText.trim() ? "pointer" : "not-allowed", fontFamily: "system-ui", fontWeight: 700, flexShrink: 0 }}>
              Save
            </button>
          </div>
          {situations.length === 0 && <p style={{ fontSize: 13, color: "#CCC", fontFamily: "system-ui", margin: "10px 0 0" }}>No situations saved yet.</p>}
          {situations.slice().reverse().map(sit => {
            const linkedSPs = (allStuckPoints || []).filter(sp => sp.situationIds?.includes(sit.id));
            return (
            <div key={sit.id} style={{ background: "#FDFAF4", border: "1px solid #EDE8D8", borderRadius: 10, padding: "11px 13px", marginBottom: 8 }}>
              <div style={{ fontSize: 14, color: "#333", fontFamily: "Georgia, serif", lineHeight: 1.5, marginBottom: 4 }}>{sit.text}</div>
              <div style={{ fontSize: 11, color: "#BBB", fontFamily: "system-ui", marginBottom: 8 }}>{fmtDate(sit.addedDate)}</div>

              {/* Linked stuck points */}
              {linkedSPs.length > 0 && (
                <div style={{ marginBottom: 10, paddingLeft: 10, borderLeft: "2px solid #E8D8B0" }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: "#C4973A", letterSpacing: "0.1em", textTransform: "uppercase", fontFamily: "system-ui", marginBottom: 6 }}>Stuck Points</div>
                  {linkedSPs.map(sp => (
                    <div key={sp.id} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <div style={{ flex: 1, fontSize: 13, color: "#555", fontFamily: "Georgia, serif", lineHeight: 1.4, fontStyle: "italic" }}>"{sp.text}"</div>
                      <button onClick={() => onStartFromSituationAndSP(sit, sp)}
                        style={{ flexShrink: 0, padding: "4px 10px", borderRadius: 100, border: "none", background: "#B87830", color: "#FFF", fontSize: 12, cursor: "pointer", fontFamily: "system-ui", fontWeight: 700, whiteSpace: "nowrap" }}>
                        Start →
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: "flex", gap: 8, marginBottom: sitSPInputId === sit.id ? 8 : 0, flexWrap: "wrap" }}>
                <button onClick={() => onStartFromSituation(sit)}
                  style={{ flex: 1, minWidth: 120, padding: "7px 12px", borderRadius: 100, border: "none", background: "#B87830", color: "#FFF", fontSize: 13, cursor: "pointer", fontFamily: "system-ui", fontWeight: 700 }}>
                  Start worksheet →
                </button>
                <button onClick={() => { setSitSPInputId(sitSPInputId === sit.id ? null : sit.id); setSitSPText(""); }}
                  style={{ padding: "7px 12px", borderRadius: 100, border: `1.5px solid ${sitSPInputId === sit.id ? "#5B7FC4" : "#DDD"}`, background: sitSPInputId === sit.id ? "#EEF2F9" : "#FFF", color: sitSPInputId === sit.id ? "#5B7FC4" : "#AAA", fontSize: 13, cursor: "pointer", fontFamily: "system-ui", fontWeight: 600 }}>
                  + Stuck point
                </button>
                <button onClick={() => onDeleteSituation(sit.id)}
                  style={{ padding: "7px 12px", borderRadius: 100, border: "1.5px solid #EEE", background: "#FFF", color: "#BBB", fontSize: 13, cursor: "pointer", fontFamily: "system-ui" }}>
                  Delete
                </button>
              </div>
              {sitSPInputId === sit.id && (
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <input autoFocus value={sitSPText} onChange={e => setSitSPText(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && handleAddSPFromSit(sit.id)}
                    placeholder='"I should have handled this better."'
                    style={{ flex: 1, border: "1.5px solid #5B7FC4", borderRadius: 8, padding: "8px 11px", fontSize: 13, fontFamily: "Georgia, serif", color: "#333", outline: "none" }} />
                  <button onClick={() => handleAddSPFromSit(sit.id)} disabled={!sitSPText.trim()}
                    style={{ padding: "8px 12px", borderRadius: 8, border: "none", background: sitSPText.trim() ? "#5B7FC4" : "#DDD", color: "#FFF", fontSize: 13, cursor: sitSPText.trim() ? "pointer" : "not-allowed", fontFamily: "system-ui", fontWeight: 700 }}>
                    Add
                  </button>
                </div>
              )}
            </div>
            );
          })}
        </div>

        {/* Stuck Point Log */}
        <div style={{ background: "#FFF", borderRadius: 16, padding: "18px", marginBottom: 14, boxShadow: "0 2px 12px rgba(0,0,0,0.05)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0, fontSize: 16, color: "#1A1A1A" }}>Stuck Point Log</h3>
            <button onClick={onLog} style={{ fontSize: 13, color: "#5B7FC4", background: "none", border: "none", cursor: "pointer", fontFamily: "system-ui", fontWeight: 600 }}>View all →</button>
          </div>
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            <input value={spText} onChange={e => setSpText(e.target.value)} onKeyDown={e => e.key === "Enter" && handleAddSP()}
              placeholder='"I am not safe anywhere."'
              style={{ flex: 1, border: "1.5px solid #DDD", borderRadius: 10, padding: "10px 12px", fontSize: 14, fontFamily: "Georgia, serif", color: "#333", outline: "none", background: "#FAFAFA" }}
              onFocus={e => e.target.style.borderColor = "#5B7FC4"}
              onBlur={e => e.target.style.borderColor = "#DDD"} />
            <button onClick={handleAddSP} disabled={!spText.trim()}
              style={{ padding: "10px 14px", borderRadius: 10, border: "none", background: spText.trim() ? "#5B7FC4" : "#DDD", color: "#FFF", fontSize: 14, cursor: spText.trim() ? "pointer" : "not-allowed", fontFamily: "system-ui", fontWeight: 700, flexShrink: 0 }}>
              Add
            </button>
          </div>
          {spCount === 0
            ? <p style={{ fontSize: 13, color: "#CCC", fontFamily: "system-ui", margin: 0 }}>No stuck points yet — add one above.</p>
            : <>
                {recentStuckPoints.map(pt => (
                  <div key={pt.id} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <div style={{ flex: 1, fontSize: 14, color: "#333", fontFamily: "Georgia, serif", lineHeight: 1.4 }}>"{pt.text}"</div>
                    <button onClick={() => onNew(pt.text, null)}
                      style={{ flexShrink: 0, padding: "5px 11px", borderRadius: 100, border: "1.5px solid #5B7FC4", background: "#FFF", color: "#5B7FC4", fontSize: 12, cursor: "pointer", fontFamily: "system-ui", fontWeight: 700, whiteSpace: "nowrap" }}>
                      Start →
                    </button>
                  </div>
                ))}
                {spCount > recentStuckPoints.length && (
                  <button onClick={onLog} style={{ fontSize: 12, color: "#AAA", fontFamily: "system-ui", background: "none", border: "none", cursor: "pointer", padding: 0, marginTop: 4 }}>
                    +{spCount - recentStuckPoints.length} more in your log →
                  </button>
                )}
              </>
          }
        </div>

        {/* Recent Worksheets */}
        <div style={{ background: "#FFF", borderRadius: 16, padding: "18px", boxShadow: "0 2px 12px rgba(0,0,0,0.05)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <h3 style={{ margin: 0, fontSize: 16, color: "#1A1A1A" }}>Recent Worksheets</h3>
            {recent.length > 0 && <button onClick={onHistory} style={{ fontSize: 13, color: "#5B7FC4", background: "none", border: "none", cursor: "pointer", fontFamily: "system-ui", fontWeight: 600 }}>View all →</button>}
          </div>
          {recent.length === 0
            ? <p style={{ fontSize: 13, color: "#CCC", fontFamily: "system-ui", margin: 0 }}>No worksheets completed yet.</p>
            : recent.slice(-3).reverse().map(ws => (
                <div key={ws.id} style={{ borderBottom: "1px solid #F0F0F0", paddingBottom: 10, marginBottom: 10 }}>
                  <div style={{ fontSize: 11, color: "#BBB", fontFamily: "system-ui", marginBottom: 2 }}>{fmtDate(ws.date)}</div>
                  <div style={{ fontSize: 14, color: "#333", lineHeight: 1.4 }}>"{ws.stuckPoint}"</div>
                </div>
              ))
          }
        </div>
      </div>
    </div>
  );
}

// ─── Root App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [screen, setScreen] = useState("home");
  const [wsInit, setWsInit] = useState(null);
  const [completedWS, setCompletedWS] = useState(null);
  const [viewingWS, setViewingWS] = useState(null);
  const [recent, setRecent] = useState([]);
  const [stuckPoints, setStuckPoints] = useState([]);
  const [situations, setSituations] = useState([]);
  const [drafts, setDrafts] = useState([]);

  const refresh = useCallback(async () => {
    const ws  = await db.get("worksheets")    || [];
    const pts = await db.get("stuck-points")  || [];
    const sit = await db.get("situations")    || [];
    const dft = await db.get("drafts")        || [];
    setRecent(ws); setStuckPoints(pts); setSituations(sit); setDrafts(dft);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { if (screen === "home") refresh(); }, [screen, refresh]);

  const addStuckPoint = useCallback(async (text, situationId = null) => {
    const pts = await db.get("stuck-points") || [];
    pts.push({ id: uid(), text, addedDate: new Date().toISOString(), worksheetCount: 0, situationIds: situationId ? [situationId] : [] });
    await db.set("stuck-points", pts);
    setStuckPoints(pts);
  }, []);

  const addSituation = useCallback(async text => {
    const sit = await db.get("situations") || [];
    sit.push({ id: uid(), text, addedDate: new Date().toISOString() });
    await db.set("situations", sit);
    setSituations(sit);
  }, []);

  const deleteSituation = useCallback(async id => {
    const sit = (await db.get("situations") || []).filter(s => s.id !== id);
    await db.set("situations", sit);
    setSituations(sit);
  }, []);

  const saveDraft = useCallback(async ({ step, answers, emotionData, beliefRating, reBeliefRating, patterns, captured, logEntry, draftId }) => {
    const existing = await db.get("drafts") || [];
    const id = draftId || uid();
    const draft = { id, savedAt: new Date().toISOString(), step, answers, emotionData, beliefRating, reBeliefRating, patterns, captured, logEntry };
    const updated = draftId ? existing.map(d => d.id === draftId ? draft : d) : [...existing, draft];
    await db.set("drafts", updated);
    setDrafts(updated);
    setScreen("home");
  }, []);

  const discardDraft = useCallback(async id => {
    const updated = (await db.get("drafts") || []).filter(d => d.id !== id);
    await db.set("drafts", updated);
    setDrafts(updated);
  }, []);

  const startWS = (sp, situation, logEntry = null, draft = null) => {
    setWsInit({ sp, situation, logEntry, draft });
    setScreen("worksheet");
  };

  const handleComplete = async ({ answers, emotionData, beliefRating, reBeliefRating, patterns, captured, logEntry, draftId }) => {
    // Remove draft if this was one
    if (draftId) {
      const updated = (await db.get("drafts") || []).filter(d => d.id !== draftId);
      await db.set("drafts", updated);
    }
    const id = uid();
    const stuckPoint = answers.stuck_point?.trim() || "";
    const ws = { id, date: new Date().toISOString(), stuckPoint, answers, emotionData, beliefRating, reBeliefRating, patterns, captured };
    const allWs = await db.get("worksheets") || [];
    allWs.push({ id, date: ws.date, stuckPoint, beliefBefore: beliefRating, beliefAfter: reBeliefRating });
    await db.set("worksheets", allWs);
    await db.set(`worksheet:${id}`, ws);
    let pts = await db.get("stuck-points") || [];
    if (logEntry) pts = pts.map(p => p.id === logEntry.id ? { ...p, worksheetCount: p.worksheetCount + 1 } : p);
    for (const sp of captured) { if (!pts.some(p => p.text === sp)) pts.push({ id: uid(), text: sp, addedDate: new Date().toISOString(), worksheetCount: 0 }); }
    await db.set("stuck-points", pts);
    setCompletedWS(ws);
    setScreen("completion");
  };

  const viewWS = async id => {
    const ws = await db.get(`worksheet:${id}`);
    setViewingWS(ws);
    setScreen("ws-detail");
  };

  // Build WorksheetScreen props — either from a draft resume or a fresh start
  const wsProps = wsInit?.draft ? {
    key: wsInit.draft.id,
    draftId: wsInit.draft.id,
    initialStep: wsInit.draft.step,
    initialAnswers: wsInit.draft.answers,
    initialEmotionData: wsInit.draft.emotionData,
    initialBeliefRating: wsInit.draft.beliefRating,
    initialReBeliefRating: wsInit.draft.reBeliefRating,
    initialPatterns: wsInit.draft.patterns,
    initialCaptured: wsInit.draft.captured,
    logEntry: wsInit.draft.logEntry,
  } : {
    key: wsInit?.sp || wsInit?.situation || "new",
    initialStuckPoint: wsInit?.sp,
    initialSituation: wsInit?.situation,
    logEntry: wsInit?.logEntry,
  };

  return (
    <>
      {screen === "home" && (
        <HomeScreen
          onNew={(sp, sit) => startWS(sp, sit)}
          onHistory={() => setScreen("history")}
          onLog={() => setScreen("log")}
          onAddStuckPoint={addStuckPoint}
          onAddSituation={addSituation}
          onStartFromSituation={sit => startWS(null, sit.text)}
          onStartFromSituationAndSP={(sit, sp) => startWS(sp.text, sit.text, null)}
          onDeleteSituation={deleteSituation}
          onResumeDraft={draft => startWS(null, null, null, draft)}
          onDiscardDraft={discardDraft}
          recent={recent}
          spCount={stuckPoints.length}
          recentStuckPoints={stuckPoints.slice(-3).reverse()}
          situations={situations}
          drafts={drafts}
          allStuckPoints={stuckPoints}
        />
      )}
      {screen === "worksheet" && (
        <WorksheetScreen
          {...wsProps}
          onComplete={handleComplete}
          onSaveDraft={saveDraft}
          onBack={() => setScreen("home")}
        />
      )}
      {screen === "completion" && completedWS && (
        <CompletionScreen ws={completedWS} onNewWorksheet={sp => startWS(sp, null)} onHome={() => setScreen("home")} />
      )}
      {screen === "history" && <HistoryScreen onBack={() => setScreen("home")} onView={viewWS} />}
      {screen === "ws-detail" && viewingWS && <WorksheetDetail ws={viewingWS} onBack={() => setScreen("history")} />}
      {screen === "log" && <StuckPointLog onBack={() => setScreen("home")} onStartWorksheet={pt => startWS(pt.text, null, pt)} />}
    </>
  );
}
