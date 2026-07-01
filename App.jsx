import React, { useState, useEffect, useCallback } from "react";

// ─── Storage ──────────────────────────────────────────────────────────────────
const db = {
  get(key) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch { return null; } },
  set(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch {} },
};
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function fmtDate(iso) { return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); }

// ─── Share ────────────────────────────────────────────────────────────────────
function buildText(ws) {
  const sections = [
    { label: "A. SITUATION", value: ws.answers?.situation },
    { label: "B. THOUGHT / STUCK POINT", value: ws.answers?.stuck_point ? `${ws.answers.stuck_point}\nBelief rating: ${ws.beliefRating ?? "—"}%` : null },
    { label: "C. EMOTIONS (initial)", value: fmtEmotions(ws.emotionData?.emotions) },
    { label: "D1. Evidence for?", value: ws.answers?.evidence_for },
    { label: "D2. Evidence against?", value: ws.answers?.evidence_against },
    { label: "D3. Habit or fact?", value: ws.answers?.habit_or_fact },
    { label: "D4. Not including all the information?", value: ws.answers?.not_all_info },
    { label: "D5. All-or-none?", value: ws.answers?.all_or_none },
    { label: "D6. Extreme or exaggerated?", value: ws.answers?.extreme_exaggerated },
    { label: "D7. Focused on just one piece?", value: ws.answers?.one_piece },
    { label: "D8. Source dependable?", value: ws.answers?.source_dependable },
    { label: "D9. Confusing possible with likely?", value: ws.answers?.possible_vs_likely },
    { label: "D10. Based on feelings or facts?", value: ws.answers?.feelings_or_facts },
    { label: "D11. Focused on unrelated parts?", value: ws.answers?.unrelated_parts },
    { label: "E. PROBLEMATIC PATTERNS", value: ws.patterns?.join(", ") },
    { label: "F. ALTERNATIVE THOUGHT(S)", value: ws.answers?.alternative_thought },
    { label: "G. RE-RATE STUCK POINT BELIEF", value: ws.reBeliefRating != null ? `${ws.reBeliefRating}%` : null },
    { label: "H. EMOTIONS (re-rated)", value: fmtEmotions(ws.emotionData?.re_emotions) },
  ];
  const body = sections.map(s => `${s.label}\n${s.value || "(blank)"}`).join("\n\n---\n\n");
  return `CPT CHALLENGING BELIEFS WORKSHEET\n${fmtDate(ws.date)}\n\n${"─".repeat(40)}\n\n${body}`;
}
function fmtEmotions(list) { return list?.length ? list.map(e => `${e.name} (${e.intensity}%)`).join(", ") : null; }

async function shareWS(ws) {
  const text = buildText(ws);
  const title = `CPT Worksheet — ${fmtDate(ws.date)}`;
  if (navigator.share) { try { await navigator.share({ title, text }); return "shared"; } catch {} }
  try { await navigator.clipboard.writeText(text); return "copied"; } catch {}
  const blob = new Blob([text], { type: "text/plain" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${title}.txt`; a.click();
  return "downloaded";
}

// ─── Emotion categories ───────────────────────────────────────────────────────
const EMOTION_CATS = [
  { name: "Fear & Anxiety",       color: "#5170B8", emotions: ["Afraid","Anxious","Apprehensive","Dread","Nervous","On edge","Panicked","Scared","Terrified","Uneasy","Worried"] },
  { name: "Sadness & Grief",      color: "#7B5BA6", emotions: ["Dejected","Depressed","Despairing","Empty","Grieving","Heartbroken","Hopeless","Lonely","Melancholy","Sad","Sorrowful"] },
  { name: "Anger & Frustration",  color: "#B85252", emotions: ["Angry","Annoyed","Bitter","Contemptuous","Disgusted","Enraged","Frustrated","Furious","Hostile","Irritated","Resentful"] },
  { name: "Shame & Guilt",        color: "#B07030", emotions: ["Ashamed","Defective","Embarrassed","Guilty","Humiliated","Inadequate","Regretful","Self-conscious","Worthless"] },
  { name: "Numbness & Confusion", color: "#5A8A7A", emotions: ["Bewildered","Conflicted","Confused","Detached","Disconnected","Frozen","Numb","Overwhelmed","Shocked"] },
  { name: "Relief & Hope",        color: "#3D8B72", emotions: ["Accepting","Calm","Content","Empowered","Grateful","Hopeful","Lighter","Peaceful","Relieved","Safe","Settled"] },
];

// ─── Problematic patterns ─────────────────────────────────────────────────────
const PATTERNS = [
  { name: "Jumping to Conclusions",    desc: "Assuming you know what others think, or predicting the future, without enough evidence. Includes mind reading and fortune telling." },
  { name: "Exaggerating / Minimizing", desc: "Blowing the importance of something way out of proportion — or shrinking it down to make it seem unimportant." },
  { name: "Ignoring Important Parts",  desc: "Focusing on one detail of a situation and ignoring other relevant information that would give a fuller picture." },
  { name: "Overgeneralizing",          desc: "Drawing a sweeping conclusion based on a single event. Using words like always, never, everyone, or no one." },
  { name: "All-or-Nothing Thinking",   desc: "Seeing things in black-and-white, with no middle ground. If it's not perfect, it's a total failure." },
  { name: "Emotional Reasoning",       desc: "Taking feelings as evidence of truth. \"I feel like a burden, so I must be one.\" Feelings are real but not always factual." },
  { name: "Overly Responsible",        desc: "Taking on more blame or responsibility than is warranted. Holding yourself accountable for things outside your control." },
  { name: "Blaming Others",            desc: "Holding others entirely responsible for your pain or problems, without acknowledging your own role or other factors." },
  { name: "Should / Must Statements",  desc: "Rigid rules about how you or others must behave. Leads to guilt when you fall short, or resentment when others do." },
  { name: "Disregarding the Positive", desc: "Discounting or explaining away positive experiences so they don't count, focusing only on what went wrong." },
];

// ─── Worksheet sections ───────────────────────────────────────────────────────
const STEPS = [
  {
    id: "situation", section: "A", label: "Situation", type: "textarea",
    question: "Describe the situation or event.",
    description: "Write down what actually happened — the observable facts, not your interpretation. Think of what a video camera would record: who was there, what occurred, when and where. Keep it brief and factual. This is just the context for the stuck point you'll work on next.",
    hint: "Facts only — no interpretations yet.",
    placeholder: "e.g., My friend didn't respond to my text for two days.",
  },
  {
    id: "stuck_point", section: "B", label: "Thought / Stuck Point", type: "stuck_point",
    question: "What thought or stuck point do you want to examine?",
    description: "A stuck point is a specific belief that keeps you distressed and stuck. It's usually a firm conclusion you've drawn from what happened — about yourself, other people, or the world. It tends to feel very certain and absolute, even when the evidence doesn't fully support it. After writing it, rate how strongly you believe it right now (0 = don't believe it at all, 100 = completely certain it's true).",
    hint: "Write it as one clear statement, then rate your belief 0–100%.",
    placeholder: '"She doesn\'t care about me." or "I should have prevented this."',
    hasSuggestions: true,
  },
  {
    id: "emotions", section: "C", label: "Emotions", type: "emotions",
    question: "What emotions do you feel when you have this thought?",
    description: "Identify what you feel emotionally when this stuck point comes up. These are your starting emotions before you challenge the thought — you'll re-rate them at the end. Rate the intensity of each from 0 (not present) to 100 (most intense imaginable).",
    hint: "Select emotions and rate each 0–100.",
  },
  {
    id: "evidence_for", section: "D1", label: "Evidence For", type: "textarea",
    question: "Evidence for?",
    description: "What concrete, observable facts support this stuck point? Evidence must be things that actually happened — not feelings, assumptions, or other thoughts. Think of what would hold up in court: something you directly witnessed, something someone actually said or did. Feelings are real but they are not evidence.",
    hint: "Facts only. What would a camera have captured?",
    placeholder: "e.g., She did not reply for 48 hours.",
  },
  {
    id: "evidence_against", section: "D2", label: "Evidence Against", type: "textarea",
    question: "Evidence against?",
    description: "What concrete facts contradict or complicate this stuck point? When we're distressed, we tend to notice confirming evidence and filter out disconfirming evidence — this is confirmation bias. Actively searching for contrary facts gives you a more complete and accurate picture.",
    hint: "Consider past patterns and other observable information you might be overlooking.",
    placeholder: "e.g., She has responded quickly many times before. She reached out first last month.",
  },
  {
    id: "habit_or_fact", section: "D3", label: "Habit or Fact?", type: "textarea",
    question: "Is this a habit or a fact?",
    description: "Some thoughts feel like facts simply because we've thought them so many times they've become automatic. A habit of mind feels true without needing evidence — it's just a well-worn groove. A fact is something you can point to with actual evidence. Which is this stuck point?",
    hint: "Has this thought become automatic? Or can you point to specific facts that prove it?",
    placeholder: "e.g., This feels true because I've believed it for years, but it's a habit — not a fact I can point to.",
  },
  {
    id: "not_all_info", section: "D4", label: "Not Including All Information", type: "textarea",
    question: "Are you not including all of the information?",
    description: "When we're distressed, we tend to narrow in on certain details and leave out others that don't fit the conclusion we've already drawn. What's missing from the picture? Is there context, history, or information about the other person's situation that you haven't factored in?",
    hint: "What relevant information might you be leaving out of the picture?",
    placeholder: "e.g., I haven't considered that she mentioned having a rough week at work.",
  },
  {
    id: "all_or_none", section: "D5", label: "All-or-None?", type: "textarea",
    question: "Are you thinking in all-or-none terms?",
    description: "Stuck points often contain absolute language that makes conclusions feel more certain than the evidence supports. Words like always, never, everyone, no one, completely, or nothing signal black-and-white thinking. Real situations almost always have more nuance. Where are the exceptions? What would a more accurate, middle-ground version of this thought look like?",
    hint: "Does your stuck point use absolute language? What's the more nuanced version?",
    placeholder: 'e.g., "She never responds" — actually she usually does. This is one time.',
  },
  {
    id: "extreme_exaggerated", section: "D6", label: "Extreme or Exaggerated?", type: "textarea",
    question: "Is this thought extreme or exaggerated?",
    description: "Even when something is partly true, our minds under stress can amplify it far beyond what the evidence supports. Ask yourself: is the conclusion in proportion to what actually happened? Could a neutral outside observer agree with the full weight of this belief, or would they say you're being harder on yourself than the facts warrant?",
    hint: "Is the conclusion proportionate to what actually happened?",
    placeholder: "e.g., One delayed text probably doesn't mean the entire friendship is over.",
  },
  {
    id: "one_piece", section: "D7", label: "Focused on Just One Piece", type: "textarea",
    question: "Are you focused on just one piece of the situation?",
    description: "Sometimes we fixate on a single detail and let it stand in for the whole situation, ignoring everything else that happened. Step back and look at the full sequence of events. Is there a fuller picture that this one piece is being pulled out of?",
    hint: "What's the bigger picture this detail is being taken out of?",
    placeholder: "e.g., I'm fixating on the lack of a reply and ignoring the rest of our recent interactions.",
  },
  {
    id: "source_dependable", section: "D8", label: "Source Dependable?", type: "textarea",
    question: "Is the source of this belief dependable?",
    description: "Where did this belief come from? Is it based on something someone told you? Your own assumption? A feeling you had in the moment? Old messages you absorbed about yourself growing up? The source of a belief matters — information from a distressed state, an unreliable person, or a traumatic moment may not be a reliable reporter of truth.",
    hint: "Where did this belief come from? Is that source trustworthy and accurate?",
    placeholder: "e.g., This belief came from my own assumption, not from anything she actually said.",
  },
  {
    id: "possible_vs_likely", section: "D9", label: "Possible vs. Likely", type: "textarea",
    question: "Are you confusing possible with likely?",
    description: "Almost anything is technically possible. But possible and likely are very different things. Just because something could be true doesn't mean it's the most probable explanation. Given everything you actually know, what's a realistic, likely explanation — versus a worst-case scenario you've jumped to?",
    hint: "It's possible, but is it actually likely? What does the evidence point toward?",
    placeholder: "e.g., It's possible she's upset with me, but it's more likely she's just been busy — that fits the evidence better.",
  },
  {
    id: "feelings_or_facts", section: "D10", label: "Feelings or Facts?", type: "textarea",
    question: "Are you basing this on feelings or facts?",
    description: "Emotional reasoning is when we use how we feel as proof of what's true — \"I feel like a failure, so I must be one.\" Feelings are real and important, but they are not objective reporters of reality. They reflect your current nervous system state and thought patterns, not fixed truths. The fact that something feels true does not make it true.",
    hint: "Are you treating a feeling as if it were evidence? Can you separate the feeling from the fact?",
    placeholder: "e.g., I feel dismissed, but feeling dismissed doesn't prove I was — that's a feeling, not a fact.",
  },
  {
    id: "unrelated_parts", section: "D11", label: "Focused on Unrelated Parts", type: "textarea",
    question: "Are you focused on parts that are unrelated to the stuck point?",
    description: "Sometimes our reasoning drifts toward details that feel emotionally significant but don't actually have a logical connection to the conclusion we've drawn. Look at the chain of reasoning behind your stuck point. Is every piece of it actually relevant, or have unrelated thoughts or memories crept in and reinforced a conclusion they don't really support?",
    hint: "Is everything in your reasoning actually relevant to this specific belief?",
    placeholder: "e.g., I'm pulling in an old unrelated memory that's making this feel more certain than it is.",
  },
  {
    id: "patterns", section: "E", label: "Problematic Patterns", type: "patterns",
    question: "Which problematic thinking patterns are present?",
    description: "Look back at everything you've written. Which of these patterns of problematic thinking show up in your stuck point? You may find more than one. Naming the pattern helps you recognize it more quickly in the future — and take it a little less seriously.",
    hint: "Select all that apply. There's no right or wrong number.",
  },
  {
    id: "alternative_thought", section: "F", label: "Alternative Thought(s)", type: "textarea",
    question: "What is a more balanced, accurate alternative thought?",
    description: "Based on everything you've examined — the evidence, the patterns, what you'd tell a friend — write a new thought that more completely and fairly represents the situation. This is not forced positivity. It's a thought that holds the full complexity of what you actually know. It should feel believable, even if not certain. It can be nuanced and can hold \"both/and\" instead of \"either/or.\"",
    hint: 'Try: "It\'s possible that…" or "A more complete picture is…" It should feel honest.',
    placeholder: '"She may be busy or going through something. One delayed reply doesn\'t mean she doesn\'t care — I don\'t have enough information to draw that conclusion."',
  },
  {
    id: "re_belief", section: "G", label: "Re-Rate Stuck Point", type: "re_belief",
    question: "Re-rate your belief in the original stuck point.",
    description: "After working through all of those questions, how much do you now believe the original stuck point? Rate it again on the same 0–100% scale. A shift — even a small one — is meaningful. Sometimes the shift is large. Sometimes it takes more than one worksheet to move a deeply held belief. Either way, the work matters.",
    hint: "0% = don't believe it at all. 100% = completely certain it's true.",
  },
  {
    id: "re_emotions", section: "H", label: "Emotions (re-rated)", type: "emotions",
    question: "Re-rate your emotions now.",
    description: "After working through the challenging questions, check in with how you feel. Notice any shifts — even subtle ones. Sometimes emotions soften. Sometimes new ones appear, like confusion, relief, or sadness. Sometimes you feel exactly the same, and that's okay — the work you've done still matters, even when the shift isn't immediate.",
    hint: "Re-rate the same emotions or add new ones. Same 0–100 scale.",
  },
];

const SECTION_COLORS = {
  A: { bg: "#EEF6F3", accent: "#4A9B84", label: "Situation" },
  B: { bg: "#EEF2F9", accent: "#5B7FC4", label: "Thought / Stuck Point" },
  C: { bg: "#F5F0F9", accent: "#8B65C1", label: "Emotions" },
  D1:{ bg: "#FDF6EE", accent: "#B87830", label: "Challenging Thoughts" },
  D2:{ bg: "#FDF6EE", accent: "#B87830", label: "Challenging Thoughts" },
  D3:{ bg: "#FDF6EE", accent: "#B87830", label: "Challenging Thoughts" },
  D4:{ bg: "#FDF6EE", accent: "#B87830", label: "Challenging Thoughts" },
  D5:{ bg: "#FDF6EE", accent: "#B87830", label: "Challenging Thoughts" },
  D6:{ bg: "#FDF6EE", accent: "#B87830", label: "Challenging Thoughts" },
  D7:{ bg: "#FDF6EE", accent: "#B87830", label: "Challenging Thoughts" },
  D8:{ bg: "#FDF6EE", accent: "#B87830", label: "Challenging Thoughts" },
  D9:{ bg: "#FDF6EE", accent: "#B87830", label: "Challenging Thoughts" },
  D10:{ bg: "#FDF6EE", accent: "#B87830", label: "Challenging Thoughts" },
  D11:{ bg: "#FDF6EE", accent: "#B87830", label: "Challenging Thoughts" },
  E: { bg: "#FDF0F0", accent: "#B85252", label: "Problematic Patterns" },
  F: { bg: "#EEF6F3", accent: "#3D8B72", label: "Alternative Thought" },
  G: { bg: "#EEF2F9", accent: "#5B7FC4", label: "Re-Rate Belief" },
  H: { bg: "#F5F0F9", accent: "#7B5BA6", label: "Emotions (re-rated)" },
};

const UNIQUE_SECTIONS = ["A","B","C","D","E","F","G","H"];

// ─── AI ───────────────────────────────────────────────────────────────────────
async function fetchSuggestions(situation, existing = []) {
  const note = existing.length ? `\n\nDon't repeat:\n${existing.map(s => `- ${s}`).join("\n")}` : "";
  const apiKey = localStorage.getItem('apiKey') || '';
  if (!apiKey) return [];
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({ model: "claude-sonnet-4-6", max_tokens: 800,
      messages: [{ role: "user", content: `You are helping someone use a CPT Challenging Beliefs Worksheet. Suggest 5 stuck points — specific first-person belief statements — based on this situation. Cover CPT themes (safety, trust, power/control, esteem, intimacy) where relevant. Make them concrete and specific to the situation, not generic.${note}\n\nSituation: ${situation || "(not described yet — give common trauma-related stuck points)"}\n\nReturn ONLY a JSON array of 5 strings. No explanation, no markdown.` }]
    })
  });
  const data = await res.json();
  const text = data.content?.map(b => b.text || "").join("") || "[]";
  return JSON.parse(text.replace(/```json|```/g, "").trim());
}

// ─── UI Components ────────────────────────────────────────────────────────────

function EmotionPicker({ selected, onToggle, onRate, previous = [] }) {
  const [cat, setCat] = useState(0);
  const [custom, setCustom] = useState("");
  const isSel = n => selected.some(e => e.name === n);
  const C = EMOTION_CATS[cat];

  return (
    <div>
      {previous.length > 0 && selected.length === 0 && (
        <button onClick={() => previous.forEach(e => onToggle({ ...e }))} style={{ width: "100%", padding: "10px", borderRadius: 10, border: "1.5px dashed #8B65C1", background: "#F9F5FF", color: "#8B65C1", fontSize: 14, cursor: "pointer", fontFamily: "system-ui", marginBottom: 14, fontWeight: 600 }}>
          ↑ Load emotions from Section C to re-rate
        </button>
      )}
      {selected.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div style={S.label}>Selected — drag to rate intensity 0–100</div>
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
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
        {EMOTION_CATS.map((c, i) => (
          <button key={c.name} onClick={() => setCat(i)} style={{ padding: "5px 10px", borderRadius: 100, fontSize: 12, cursor: "pointer", fontFamily: "system-ui", fontWeight: cat === i ? 700 : 500, border: `1.5px solid ${c.color}`, background: cat === i ? c.color : "transparent", color: cat === i ? "#fff" : c.color, transition: "all 0.15s" }}>{c.name}</button>
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginBottom: 12 }}>
        {C.emotions.map(em => {
          const sel = isSel(em);
          return <button key={em} onClick={() => onToggle({ name: em, intensity: 50 })} style={{ padding: "6px 13px", borderRadius: 100, fontSize: 14, cursor: "pointer", fontFamily: "Georgia, serif", border: `1.5px solid ${sel ? C.color : "#DDD"}`, background: sel ? C.color : "#FAFAFA", color: sel ? "#FFF" : "#444", transition: "all 0.15s" }}>{em}</button>;
        })}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <input value={custom} onChange={e => setCustom(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && custom.trim() && !isSel(custom.trim())) { onToggle({ name: custom.trim(), intensity: 50 }); setCustom(""); } }} placeholder="Add your own…" style={{ flex: 1, border: "1.5px solid #DDD", borderRadius: 8, padding: "9px 12px", fontSize: 14, fontFamily: "Georgia, serif", color: "#444", background: "#FAFAFA", outline: "none" }} />
        <button onClick={() => { if (custom.trim() && !isSel(custom.trim())) { onToggle({ name: custom.trim(), intensity: 50 }); setCustom(""); } }} disabled={!custom.trim()} style={{ padding: "9px 14px", borderRadius: 8, background: custom.trim() ? "#7B5BA6" : "#DDD", color: "#FFF", border: "none", fontSize: 14, cursor: custom.trim() ? "pointer" : "not-allowed", fontFamily: "system-ui", fontWeight: 600 }}>Add</button>
      </div>
    </div>
  );
}

function PatternsPicker({ selected, onToggle }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {PATTERNS.map(p => {
        const sel = selected.includes(p.name);
        return (
          <button key={p.name} onClick={() => onToggle(p.name)} style={{ textAlign: "left", padding: "13px 14px", borderRadius: 12, border: `1.5px solid ${sel ? "#B85252" : "#E5E5E5"}`, background: sel ? "#FDF0F0" : "#FAFAFA", cursor: "pointer", transition: "all 0.15s" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ width: 20, height: 20, borderRadius: 6, border: `2px solid ${sel ? "#B85252" : "#CCC"}`, background: sel ? "#B85252" : "#FFF", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                {sel && <span style={{ color: "#FFF", fontSize: 12, fontWeight: 700 }}>✓</span>}
              </div>
              <span style={{ fontSize: 14, fontWeight: 700, color: sel ? "#8B2222" : "#333", fontFamily: "system-ui" }}>{p.name}</span>
            </div>
            <p style={{ margin: "6px 0 0 30px", fontSize: 13, color: "#777", fontFamily: "system-ui", lineHeight: 1.55 }}>{p.desc}</p>
          </button>
        );
      })}
    </div>
  );
}

function BeliefSlider({ value, onChange, label }) {
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
        <div style={S.label}>{label}</div>
        <div style={{ fontSize: 28, fontWeight: 700, color: "#5B7FC4", fontFamily: "system-ui" }}>{value}<span style={{ fontSize: 14, color: "#AAA" }}>%</span></div>
      </div>
      <input type="range" min={0} max={100} value={value} onChange={e => onChange(+e.target.value)} style={{ width: "100%", accentColor: "#5B7FC4", height: 6 }} />
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#BBB", fontFamily: "system-ui", marginTop: 4 }}>
        <span>0% — Don't believe it</span>
        <span>100% — Completely certain</span>
      </div>
    </div>
  );
}

function SuggestionChips({ suggestions, loading, onLoad, onSelect, situation, hasKey = true }) {
  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <div style={S.label}>AI-suggested stuck points</div>
        <button onClick={onLoad} disabled={loading || !hasKey} title={!hasKey ? "Add your Anthropic API key in Settings" : ""} style={{ fontSize: 12, padding: "4px 12px", borderRadius: 100, border: "1.5px solid #5B7FC4", background: "#FFF", color: hasKey ? "#5B7FC4" : "#CCC", borderColor: hasKey ? "#5B7FC4" : "#CCC", cursor: (loading || !hasKey) ? "not-allowed" : "pointer", fontFamily: "system-ui", fontWeight: 600 }}>
          {loading ? "Thinking…" : suggestions.length ? "↺ Refresh" : "Suggest"}
        </button>
      </div>
      {loading && <div style={{ padding: "12px 14px", background: "#F0F4FD", borderRadius: 10, fontSize: 14, color: "#8896BF", fontFamily: "system-ui" }}>Generating suggestions based on your situation…</div>}
      {!loading && suggestions.map((s, i) => (
        <button key={i} onClick={() => onSelect(s)} style={{ display: "block", width: "100%", textAlign: "left", padding: "10px 13px", borderRadius: 10, border: "1.5px solid #D6E0F5", background: "#F7F9FF", color: "#2A3A6A", fontSize: 14, fontFamily: "Georgia, serif", lineHeight: 1.5, cursor: "pointer", marginBottom: 7 }}
          onMouseEnter={e => { e.currentTarget.style.background = "#EBF0FF"; e.currentTarget.style.borderColor = "#5B7FC4"; }}
          onMouseLeave={e => { e.currentTarget.style.background = "#F7F9FF"; e.currentTarget.style.borderColor = "#D6E0F5"; }}>
          {s}
        </button>
      ))}
      {!loading && !suggestions.length && <p style={{ fontSize: 13, color: "#BBB", fontFamily: "system-ui", margin: 0 }}>{situation ? 'Click "Suggest" for ideas based on your situation.' : 'Describe the situation first, then click "Suggest."'}</p>}
    </div>
  );
}

function StuckPointBanner({ text }) {
  if (!text) return null;
  return (
    <div style={{ width: "100%", maxWidth: 600, marginBottom: 12 }}>
      <div style={{ background: "rgba(255,255,255,0.72)", backdropFilter: "blur(4px)", borderLeft: "3px solid #C4973A", borderRadius: "0 10px 10px 0", padding: "9px 14px", display: "flex", gap: 9 }}>
        <span style={{ fontSize: 13, marginTop: 2 }}>📌</span>
        <div>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#C4973A", letterSpacing: "0.1em", textTransform: "uppercase", fontFamily: "system-ui", marginBottom: 1 }}>Working on</div>
          <div style={{ fontSize: 14, color: "#3A2E10", fontFamily: "Georgia, serif", lineHeight: 1.5, fontStyle: "italic" }}>"{text}"</div>
        </div>
      </div>
    </div>
  );
}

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
        <p style={{ fontSize: 12, color: "#999", lineHeight: 1.6, margin: "0 0 14px", fontFamily: "system-ui" }}>New stuck points that surface as you work — save them here for future worksheets.</p>
        <textarea rows={3} value={text} onChange={e => setText(e.target.value)} placeholder={'"I always push people away."'} style={{ width: "100%", boxSizing: "border-box", border: "1.5px solid #DDD", borderRadius: 10, padding: "10px 12px", fontSize: 14, fontFamily: "Georgia, serif", resize: "none", marginBottom: 8, color: "#333", outline: "none" }} />
        <button onClick={() => { if (text.trim()) { onAdd(text.trim()); setText(""); } }} disabled={!text.trim()} style={{ width: "100%", padding: "10px", borderRadius: 8, border: "none", background: text.trim() ? "#5B7FC4" : "#DDD", color: "#FFF", fontSize: 14, cursor: text.trim() ? "pointer" : "not-allowed", fontFamily: "system-ui", fontWeight: 700, marginBottom: 20 }}>Capture</button>
        <SuggestionChips suggestions={sug} loading={loading} situation={situation} onLoad={load} onSelect={s => { onAdd(s); setSug(prev => prev.filter(x => x !== s)); }} />
        {captured.length > 0 && <div style={{ marginTop: 20 }}><div style={S.label}>Saved this session ({captured.length})</div>{captured.map((sp, i) => <div key={i} style={{ background: "#F8F8FF", border: "1px solid #DDE2F5", borderRadius: 10, padding: "10px 12px", marginBottom: 8, fontSize: 14, fontFamily: "Georgia, serif", color: "#333" }}>{sp}</div>)}</div>}
      </div>
    </>
  );
}

// ─── Worksheet Screen ─────────────────────────────────────────────────────────
function WorksheetScreen({ initialStuckPoint, logEntry, onComplete, onBack }) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState(initialStuckPoint ? { stuck_point: initialStuckPoint } : {});
  const [emotionData, setEmotionData] = useState({});
  const [beliefRating, setBeliefRating] = useState(50);
  const [reBeliefRating, setReBeliefRating] = useState(50);
  const [patterns, setPatterns] = useState([]);
  const [captured, setCaptured] = useState([]);
  const [panelOpen, setPanelOpen] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [loadingSug, setLoadingSug] = useState(false);

  const cur = STEPS[step];
  const sec = SECTION_COLORS[cur?.section] || { bg: "#EEF6F3", accent: "#4A9B84", label: "" };
  const progress = (step / STEPS.length) * 100;
  const stuckPoint = answers.stuck_point?.trim() || "";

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

  const canContinue = (() => {
    if (cur?.type === "emotions") return (emotionData[cur.id] || []).length > 0;
    if (cur?.type === "patterns") return true; // optional — can proceed without selecting
    if (cur?.type === "stuck_point") return (answers.stuck_point || "").trim().length > 0;
    if (cur?.type === "re_belief") return true;
    return (answers[cur?.id] || "").trim().length > 0;
  })();

  const handleFinish = () => onComplete({ answers, emotionData, beliefRating, reBeliefRating, patterns, captured, logEntry });

  // Phase dot grouping
  const sectionOfStep = s => {
    const sec = s.section;
    return sec.startsWith("D") ? "D" : sec;
  };

  return (
    <div style={{ minHeight: "100vh", background: sec.bg, transition: "background 0.4s", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "28px 16px 100px", boxSizing: "border-box", fontFamily: "Georgia, serif" }}>
      {/* Progress bar */}
      <div style={{ position: "fixed", top: 0, left: 0, right: 0, height: 3, background: "#E0E0E0", zIndex: 100 }}>
        <div style={{ height: "100%", width: `${progress}%`, background: sec.accent, borderRadius: "0 2px 2px 0", transition: "width 0.4s, background 0.4s" }} />
      </div>

      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", maxWidth: 600, marginBottom: 10, fontFamily: "system-ui" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 800, color: sec.accent, fontFamily: "system-ui", background: sec.accent + "18", borderRadius: 6, padding: "2px 8px" }}>{cur.section}</span>
          <span style={{ fontSize: 12, fontWeight: 700, color: sec.accent, letterSpacing: "0.08em", textTransform: "uppercase" }}>{sec.label}</span>
        </div>
        <span style={{ fontSize: 12, color: "#AAA" }}>{step + 1} / {STEPS.length}</span>
      </div>

      {/* Stuck point banner */}
      {stuckPoint && !["A","B","C"].includes(cur.section) && <StuckPointBanner text={stuckPoint} />}

      {/* Card */}
      <div style={{ background: "#FFF", borderRadius: 18, padding: "28px 26px 22px", maxWidth: 600, width: "100%", boxShadow: "0 4px 28px rgba(0,0,0,0.07)" }}>
        <h2 style={{ fontSize: 19, lineHeight: 1.45, color: "#1A1A1A", margin: "0 0 12px", fontWeight: 600 }}>{cur.question}</h2>
        <div style={{ background: "#F7F9FC", border: "1px solid #E5EAF4", borderRadius: 10, padding: "12px 14px", marginBottom: 12 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#9BA3BE", letterSpacing: "0.1em", textTransform: "uppercase", fontFamily: "system-ui", marginBottom: 3 }}>What you're doing here</div>
          <p style={{ fontSize: 13, color: "#555", lineHeight: 1.7, margin: 0, fontFamily: "system-ui" }}>{cur.description}</p>
        </div>
        {cur.hint && <p style={{ fontSize: 13, color: "#999", lineHeight: 1.6, margin: "0 0 12px", fontFamily: "system-ui" }}>💡 {cur.hint}</p>}

        {/* Inputs by type */}
        {cur.type === "textarea" && (
          <textarea key={cur.id} rows={5} placeholder={cur.placeholder} value={answers[cur.id] || ""}
            onChange={e => setAnswers(prev => ({ ...prev, [cur.id]: e.target.value }))}
            style={{ width: "100%", boxSizing: "border-box", border: `1.5px solid ${sec.accent}44`, borderRadius: 10, padding: "12px 14px", fontSize: 15, fontFamily: "Georgia, serif", lineHeight: 1.7, color: "#333", resize: "vertical", background: "#FAFAFA", outline: "none" }}
            onFocus={e => (e.target.style.borderColor = sec.accent)}
            onBlur={e => (e.target.style.borderColor = sec.accent + "44")} />
        )}

        {cur.type === "stuck_point" && (
          <>
            <textarea key={cur.id} rows={4} placeholder={cur.placeholder} value={answers.stuck_point || ""}
              onChange={e => setAnswers(prev => ({ ...prev, stuck_point: e.target.value }))}
              style={{ width: "100%", boxSizing: "border-box", border: `1.5px solid ${sec.accent}44`, borderRadius: 10, padding: "12px 14px", fontSize: 15, fontFamily: "Georgia, serif", lineHeight: 1.7, color: "#333", resize: "vertical", background: "#FAFAFA", outline: "none", marginBottom: 18 }}
              onFocus={e => (e.target.style.borderColor = sec.accent)}
              onBlur={e => (e.target.style.borderColor = sec.accent + "44")} />
            <BeliefSlider value={beliefRating} onChange={setBeliefRating} label="How strongly do you believe this right now?" />
            <SuggestionChips suggestions={suggestions} loading={loadingSug} situation={answers.situation} onLoad={loadSug} onSelect={s => setAnswers(prev => ({ ...prev, stuck_point: s }))} />
          </>
        )}

        {cur.type === "emotions" && (
          <EmotionPicker
            selected={emotionData[cur.id] || []}
            onToggle={em => toggleEmotion(cur.id, em)}
            onRate={(n, v) => rateEmotion(cur.id, n, v)}
            previous={cur.id === "re_emotions" ? (emotionData["emotions"] || []) : []}
          />
        )}

        {cur.type === "patterns" && (
          <PatternsPicker selected={patterns} onToggle={p => setPatterns(prev => prev.includes(p) ? prev.filter(x => x !== p) : [...prev, p])} />
        )}

        {cur.type === "re_belief" && (
          <div>
            <div style={{ background: "#F7F9FC", borderRadius: 10, padding: "12px 14px", marginBottom: 18, fontFamily: "Georgia, serif", fontSize: 14, color: "#555", fontStyle: "italic", lineHeight: 1.5 }}>
              "{stuckPoint || "your original stuck point"}"
              {beliefRating != null && <div style={{ marginTop: 6, fontFamily: "system-ui", fontSize: 12, color: "#AAA", fontStyle: "normal" }}>Original rating: {beliefRating}%</div>}
            </div>
            <BeliefSlider value={reBeliefRating} onChange={setReBeliefRating} label="How strongly do you believe this now?" />
            {reBeliefRating < beliefRating && (
              <div style={{ marginTop: 14, padding: "10px 14px", background: "#EEF6F3", borderRadius: 10, fontSize: 13, color: "#3D8B72", fontFamily: "system-ui" }}>
                ↓ Your belief dropped {beliefRating - reBeliefRating} points. That's meaningful.
              </div>
            )}
            {reBeliefRating >= beliefRating && reBeliefRating > 0 && (
              <div style={{ marginTop: 14, padding: "10px 14px", background: "#FDF6EE", borderRadius: 10, fontSize: 13, color: "#8A5A20", fontFamily: "system-ui" }}>
                Beliefs don't always shift on the first pass. The work you've done still matters.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Nav */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", maxWidth: 600, marginTop: 16 }}>
        <button onClick={() => step === 0 ? onBack() : setStep(s => s - 1)} style={{ background: "transparent", border: "none", color: "#AAA", fontSize: 14, cursor: "pointer", fontFamily: "system-ui", padding: "10px 0" }}>
          ← {step === 0 ? "Home" : "Back"}
        </button>
        <button onClick={() => step < STEPS.length - 1 ? setStep(s => s + 1) : handleFinish()} disabled={!canContinue}
          style={{ background: canContinue ? sec.accent : "#CCC", color: "#FFF", border: "none", borderRadius: 100, padding: "12px 28px", fontSize: 15, fontFamily: "system-ui", fontWeight: 700, cursor: canContinue ? "pointer" : "not-allowed", transition: "background 0.3s" }}>
          {step === STEPS.length - 1 ? "Finish ✦" : "Continue →"}
        </button>
      </div>

      {/* Section dots */}
      <div style={{ display: "flex", gap: 8, marginTop: 20 }}>
        {UNIQUE_SECTIONS.map(sId => {
          const stepsInSec = STEPS.filter(s => sectionOfStep(s) === sId);
          const secStart = STEPS.findIndex(s => sectionOfStep(s) === sId);
          const secLen = stepsInSec.length;
          const isActive = step >= secStart && step < secStart + secLen;
          const isPast = step >= secStart + secLen;
          const c = SECTION_COLORS[sId] || SECTION_COLORS["D1"];
          return <div key={sId} title={`Section ${sId}`} style={{ width: isActive ? 20 : 8, height: 8, borderRadius: 4, background: isPast || isActive ? c.accent : "#DDD", opacity: isActive ? 1 : isPast ? 0.45 : 0.3, transition: "all 0.3s", display: "flex", alignItems: "center", justifyContent: "center" }} />;
        })}
      </div>

      {/* Capture button */}
      <button onClick={() => setPanelOpen(true)} style={{ position: "fixed", bottom: 26, right: 20, background: "#5170B8", color: "#FFF", border: "none", borderRadius: 100, padding: "11px 18px", fontSize: 14, cursor: "pointer", fontFamily: "system-ui", fontWeight: 700, boxShadow: "0 4px 20px rgba(81,112,184,0.4)", display: "flex", alignItems: "center", gap: 6, zIndex: 150 }}>
        ＋ Stuck Point
        {captured.length > 0 && <span style={{ background: "#FFF", color: "#5170B8", borderRadius: "50%", width: 17, height: 17, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800 }}>{captured.length}</span>}
      </button>
      <CapturePanel isOpen={panelOpen} onClose={() => setPanelOpen(false)} captured={captured} situation={answers.situation} onAdd={sp => setCaptured(prev => [...prev, sp])} />
    </div>
  );
}

// ─── Completion Screen ────────────────────────────────────────────────────────
function CompletionScreen({ ws, onNewWorksheet, onHome }) {
  const [shared, setShared] = useState(false);
  const fmtEm = sid => (ws.emotionData?.[sid] || []).map(e => `${e.name} (${e.intensity}%)`).join(", ");

  const summaryRows = [
    { section: "A", label: "Situation", value: ws.answers?.situation },
    { section: "B", label: "Stuck Point", value: ws.answers?.stuck_point ? `${ws.answers.stuck_point} (belief: ${ws.beliefRating}%)` : null },
    { section: "C", label: "Emotions", value: fmtEm("emotions") },
    { section: "D1", label: "Evidence For", value: ws.answers?.evidence_for },
    { section: "D2", label: "Evidence Against", value: ws.answers?.evidence_against },
    { section: "D3", label: "Habit or Fact?", value: ws.answers?.habit_or_fact },
    { section: "D4", label: "Not Including All Info?", value: ws.answers?.not_all_info },
    { section: "D5", label: "All-or-None?", value: ws.answers?.all_or_none },
    { section: "D6", label: "Extreme/Exaggerated?", value: ws.answers?.extreme_exaggerated },
    { section: "D7", label: "Focused on One Piece?", value: ws.answers?.one_piece },
    { section: "D8", label: "Source Dependable?", value: ws.answers?.source_dependable },
    { section: "D9", label: "Possible vs. Likely?", value: ws.answers?.possible_vs_likely },
    { section: "D10", label: "Feelings or Facts?", value: ws.answers?.feelings_or_facts },
    { section: "D11", label: "Focused on Unrelated Parts?", value: ws.answers?.unrelated_parts },
    { section: "E", label: "Patterns", value: ws.patterns?.join(", ") },
    { section: "F", label: "Alternative Thought", value: ws.answers?.alternative_thought },
    { section: "G", label: "Re-Rate Belief", value: ws.reBeliefRating != null ? `${ws.reBeliefRating}% (was ${ws.beliefRating}%)` : null },
    { section: "H", label: "Emotions (re-rated)", value: fmtEm("re_emotions") },
  ];

  return (
    <div style={{ minHeight: "100vh", background: "#F3F4F8", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "36px 16px 60px", fontFamily: "Georgia, serif", boxSizing: "border-box" }}>
      <div style={{ maxWidth: 640, width: "100%", background: "#FFF", borderRadius: 20, padding: "36px 28px", boxShadow: "0 4px 40px rgba(0,0,0,0.08)" }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div style={{ fontSize: 32, color: "#4A9B84", marginBottom: 8 }}>✦</div>
          <h1 style={{ fontSize: 22, margin: "0 0 6px", color: "#1A1A1A" }}>Worksheet Complete</h1>
          {ws.beliefRating != null && ws.reBeliefRating != null && (
            <p style={{ fontSize: 14, color: ws.reBeliefRating < ws.beliefRating ? "#3D8B72" : "#888", fontFamily: "system-ui", margin: "6px 0 0" }}>
              {ws.reBeliefRating < ws.beliefRating ? `Belief in stuck point shifted from ${ws.beliefRating}% → ${ws.reBeliefRating}%` : `Belief rating: ${ws.beliefRating}% → ${ws.reBeliefRating}%`}
            </p>
          )}
        </div>

        <div style={{ display: "flex", gap: 10, marginBottom: 28, flexWrap: "wrap" }}>
          <button onClick={onHome} style={{ flex: 1, minWidth: 110, padding: "10px 14px", borderRadius: 100, border: "1.5px solid #DDD", background: "#FFF", color: "#555", fontSize: 13, cursor: "pointer", fontFamily: "system-ui" }}>← Home</button>
          <button onClick={async () => { await shareWS(ws); setShared(true); setTimeout(() => setShared(false), 2500); }} style={{ flex: 1, minWidth: 110, padding: "10px 14px", borderRadius: 100, border: `1.5px solid ${shared ? "#4A9B84" : "#DDD"}`, background: shared ? "#EEF6F3" : "#FFF", color: shared ? "#3D8B72" : "#555", fontSize: 13, cursor: "pointer", fontFamily: "system-ui", fontWeight: 600 }}>
            {shared ? "✓ Shared" : "⬆ Share / Notes"}
          </button>
        </div>

        {ws.captured?.length > 0 && (
          <div style={{ background: "#EEF2F9", borderRadius: 12, padding: "16px 18px", marginBottom: 24 }}>
            <div style={S.label}>Captured Stuck Points — Saved to your log</div>
            {ws.captured.map((sp, i) => (
              <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 8 }}>
                <div style={{ flex: 1, fontSize: 14, fontFamily: "Georgia, serif", color: "#333", lineHeight: 1.5, background: "#FFF", borderRadius: 8, padding: "9px 12px", border: "1px solid #DDE2F5" }}>{sp}</div>
                <button onClick={() => onNewWorksheet(sp)} style={{ flexShrink: 0, padding: "8px 11px", borderRadius: 8, border: "none", background: "#5170B8", color: "#FFF", fontSize: 12, cursor: "pointer", fontFamily: "system-ui", fontWeight: 700 }}>New →</button>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {summaryRows.map(r => {
            const c = SECTION_COLORS[r.section] || { accent: "#888" };
            return (
              <div key={r.section + r.label} style={{ borderLeft: `3px solid ${c.accent}`, paddingLeft: 13 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 3 }}>
                  <span style={{ fontSize: 10, fontWeight: 800, color: c.accent, fontFamily: "system-ui", background: c.accent + "18", borderRadius: 4, padding: "1px 6px" }}>{r.section}</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#AAA", letterSpacing: "0.08em", textTransform: "uppercase", fontFamily: "system-ui" }}>{r.label}</span>
                </div>
                <div style={{ fontSize: 14, color: r.value ? "#1A1A1A" : "#CCC", lineHeight: 1.6, fontFamily: "Georgia, serif", whiteSpace: "pre-wrap", fontStyle: r.value ? "normal" : "italic" }}>{r.value || "Not answered"}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Worksheet Detail (history view) ─────────────────────────────────────────
function WorksheetDetail({ ws, onBack }) {
  const [shared, setShared] = useState(false);
  const fmtEm = sid => (ws.emotionData?.[sid] || []).map(e => `${e.name} (${e.intensity}%)`).join(", ");
  const rows = [
    { section: "A", label: "Situation", value: ws.answers?.situation },
    { section: "B", label: "Stuck Point", value: ws.answers?.stuck_point ? `${ws.answers.stuck_point}\nInitial belief: ${ws.beliefRating ?? "—"}%` : null },
    { section: "C", label: "Emotions", value: fmtEm("emotions") },
    { section: "D1", label: "Evidence For", value: ws.answers?.evidence_for },
    { section: "D2", label: "Evidence Against", value: ws.answers?.evidence_against },
    { section: "D3", label: "Habit or Fact?", value: ws.answers?.habit_or_fact },
    { section: "D4", label: "Not Including All Info?", value: ws.answers?.not_all_info },
    { section: "D5", label: "All-or-None?", value: ws.answers?.all_or_none },
    { section: "D6", label: "Extreme/Exaggerated?", value: ws.answers?.extreme_exaggerated },
    { section: "D7", label: "Focused on One Piece?", value: ws.answers?.one_piece },
    { section: "D8", label: "Source Dependable?", value: ws.answers?.source_dependable },
    { section: "D9", label: "Possible vs. Likely?", value: ws.answers?.possible_vs_likely },
    { section: "D10", label: "Feelings or Facts?", value: ws.answers?.feelings_or_facts },
    { section: "D11", label: "Focused on Unrelated Parts?", value: ws.answers?.unrelated_parts },
    { section: "E", label: "Patterns", value: ws.patterns?.join(", ") },
    { section: "F", label: "Alternative Thought", value: ws.answers?.alternative_thought },
    { section: "G", label: "Re-Rate Belief", value: ws.reBeliefRating != null ? `${ws.reBeliefRating}% (was ${ws.beliefRating}%)` : null },
    { section: "H", label: "Emotions (re-rated)", value: fmtEm("re_emotions") },
  ];
  return (
    <div style={{ minHeight: "100vh", background: "#F3F4F8", padding: "32px 16px 60px", boxSizing: "border-box", fontFamily: "Georgia, serif" }}>
      <div style={{ maxWidth: 600, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
          <button onClick={onBack} style={{ background: "none", border: "none", color: "#5B7FC4", fontSize: 14, cursor: "pointer", fontFamily: "system-ui", fontWeight: 600 }}>← All Worksheets</button>
          <button onClick={async () => { await shareWS(ws); setShared(true); setTimeout(() => setShared(false), 2500); }} style={{ padding: "8px 16px", borderRadius: 100, border: `1.5px solid ${shared ? "#4A9B84" : "#DDD"}`, background: shared ? "#EEF6F3" : "#FFF", color: shared ? "#3D8B72" : "#555", fontSize: 13, cursor: "pointer", fontFamily: "system-ui", fontWeight: 600 }}>
            {shared ? "✓ Shared" : "⬆ Share / Notes"}
          </button>
        </div>
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 12, color: "#AAA", fontFamily: "system-ui", marginBottom: 4 }}>{fmtDate(ws.date)}</div>
          <h2 style={{ margin: 0, fontSize: 20, color: "#1A1A1A", lineHeight: 1.4 }}>"{ws.stuckPoint}"</h2>
          {ws.beliefRating != null && ws.reBeliefRating != null && (
            <div style={{ fontSize: 13, color: ws.reBeliefRating < ws.beliefRating ? "#3D8B72" : "#888", fontFamily: "system-ui", marginTop: 6 }}>
              Belief: {ws.beliefRating}% → {ws.reBeliefRating}%
            </div>
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {rows.map(r => {
            const c = SECTION_COLORS[r.section] || { accent: "#888" };
            return (
              <div key={r.section + r.label} style={{ borderLeft: `3px solid ${c.accent}`, paddingLeft: 13 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 3 }}>
                  <span style={{ fontSize: 10, fontWeight: 800, color: c.accent, fontFamily: "system-ui", background: c.accent + "18", borderRadius: 4, padding: "1px 6px" }}>{r.section}</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#AAA", letterSpacing: "0.08em", textTransform: "uppercase", fontFamily: "system-ui" }}>{r.label}</span>
                </div>
                <div style={{ fontSize: 14, color: r.value ? "#1A1A1A" : "#CCC", lineHeight: 1.6, whiteSpace: "pre-wrap", fontStyle: r.value ? "normal" : "italic" }}>{r.value || "Not answered"}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── History ──────────────────────────────────────────────────────────────────
function HistoryScreen({ onBack, onView }) {
  const [list, setList] = useState(null);
  useEffect(() => { setList(db.get("worksheets") || []); }, []);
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
            {ws.beliefBefore != null && ws.beliefAfter != null && (
              <div style={{ fontSize: 12, color: ws.beliefAfter < ws.beliefBefore ? "#3D8B72" : "#888", fontFamily: "system-ui", marginTop: 4 }}>
                {ws.beliefBefore}% → {ws.beliefAfter}%
              </div>
            )}
          </button>
        ))}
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

  useEffect(() => { setLog(db.get("stuck-points") || []); }, []);

  const save = async updated => { setLog(updated); db.set("stuck-points", updated); };
  const add = async t => {
    const trimmed = t.trim(); if (!trimmed) return;
    await save([...(log || []), { id: uid(), text: trimmed, addedDate: new Date().toISOString(), worksheetCount: 0 }]);
    setText(""); setSug(prev => prev.filter(s => s !== t));
  };
  const del = async id => save(log.filter(p => p.id !== id));
  const loadSug = async () => { setLoading(true); try { setSug(await fetchSuggestions("", (log || []).map(p => p.text))); } catch { setSug([]); } setLoading(false); };

  return (
    <div style={{ minHeight: "100vh", background: "#F3F4F8", padding: "32px 16px 60px", boxSizing: "border-box", fontFamily: "Georgia, serif" }}>
      <div style={{ maxWidth: 600, margin: "0 auto" }}>
        <button onClick={onBack} style={{ background: "none", border: "none", color: "#5B7FC4", fontSize: 14, cursor: "pointer", fontFamily: "system-ui", fontWeight: 600 }}>← Home</button>
        <h2 style={{ fontSize: 22, margin: "16px 0 4px", color: "#1A1A1A" }}>Stuck Point Log</h2>
        <p style={{ fontSize: 13, color: "#888", fontFamily: "system-ui", lineHeight: 1.6, margin: "0 0 22px" }}>Your running list of stuck points to work through.</p>

        <div style={{ background: "#FFF", borderRadius: 14, padding: "18px", marginBottom: 20 }}>
          <div style={S.label}>Add a stuck point</div>
          <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
            <input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === "Enter" && add(text)} placeholder={'"I don\'t deserve good things."'} style={{ flex: 1, border: "1.5px solid #DDD", borderRadius: 8, padding: "9px 12px", fontSize: 14, fontFamily: "Georgia, serif", color: "#333", outline: "none" }} />
            <button onClick={() => add(text)} disabled={!text.trim()} style={{ padding: "9px 14px", borderRadius: 8, border: "none", background: text.trim() ? "#5B7FC4" : "#DDD", color: "#FFF", fontSize: 14, cursor: text.trim() ? "pointer" : "not-allowed", fontFamily: "system-ui", fontWeight: 700 }}>Add</button>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <div style={S.label}>Or get suggestions</div>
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

// ─── Home ─────────────────────────────────────────────────────────────────────
function HomeScreen({ onNew, onHistory, onLog, onSettings, recent, spCount }) {
  return (
    <div style={{ minHeight: "100vh", background: "#F3F4F8", display: "flex", flexDirection: "column", alignItems: "center", padding: "48px 16px 60px", fontFamily: "Georgia, serif", boxSizing: "border-box" }}>
      <div style={{ maxWidth: 520, width: "100%" }}>
        <div style={{ marginBottom: 36 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#4A9B84", letterSpacing: "0.12em", textTransform: "uppercase", fontFamily: "system-ui", marginBottom: 8 }}>Cognitive Processing Therapy</div>
          <h1 style={{ fontSize: 26, margin: "0 0 8px", color: "#1A1A1A", lineHeight: 1.2 }}>Challenging Beliefs Worksheet</h1>
          <p style={{ fontSize: 14, color: "#888", fontFamily: "system-ui", lineHeight: 1.6, margin: 0 }}>Handout 8.1 — Work through stuck points one section at a time.</p>
        </div>
        <button onClick={() => onNew(null)} style={{ width: "100%", padding: "16px", borderRadius: 14, border: "none", background: "#4A9B84", color: "#FFF", fontSize: 17, cursor: "pointer", fontFamily: "Georgia, serif", fontWeight: 600, marginBottom: 24, boxShadow: "0 4px 20px rgba(74,155,132,0.3)" }}>
          + Start New Worksheet
        </button>
        <div style={{ background: "#FFF", borderRadius: 16, padding: "18px", marginBottom: 14, boxShadow: "0 2px 12px rgba(0,0,0,0.05)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0, fontSize: 16, color: "#1A1A1A" }}>Stuck Point Log</h3>
            <button onClick={onLog} style={{ fontSize: 13, color: "#5B7FC4", background: "none", border: "none", cursor: "pointer", fontFamily: "system-ui", fontWeight: 600 }}>View all →</button>
          </div>
          {spCount === 0 ? <p style={{ fontSize: 13, color: "#CCC", fontFamily: "system-ui", margin: 0 }}>No stuck points yet — add them in the log or capture them mid-worksheet.</p>
            : <p style={{ fontSize: 14, color: "#555", fontFamily: "system-ui", margin: 0 }}><strong style={{ color: "#1A1A1A" }}>{spCount}</strong> stuck point{spCount !== 1 ? "s" : ""} in your log.</p>}
        </div>
        <div style={{ background: "#FFF", borderRadius: 16, padding: "18px", boxShadow: "0 2px 12px rgba(0,0,0,0.05)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0, fontSize: 16, color: "#1A1A1A" }}>Recent Worksheets</h3>
            {recent.length > 0 && <button onClick={onHistory} style={{ fontSize: 13, color: "#5B7FC4", background: "none", border: "none", cursor: "pointer", fontFamily: "system-ui", fontWeight: 600 }}>View all →</button>}
          </div>
          {recent.length === 0 ? <p style={{ fontSize: 13, color: "#CCC", fontFamily: "system-ui", margin: 0 }}>No worksheets completed yet.</p>
            : recent.slice(-3).reverse().map(ws => (
              <div key={ws.id} style={{ borderBottom: "1px solid #F0F0F0", paddingBottom: 10, marginBottom: 10 }}>
                <div style={{ fontSize: 11, color: "#BBB", fontFamily: "system-ui", marginBottom: 2 }}>{fmtDate(ws.date)}</div>
                <div style={{ fontSize: 14, color: "#333", lineHeight: 1.4 }}>"{ws.stuckPoint}"</div>
                {ws.beliefBefore != null && <div style={{ fontSize: 12, color: "#888", fontFamily: "system-ui", marginTop: 2 }}>{ws.beliefBefore}% → {ws.beliefAfter}%</div>}
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}

// ─── Root ─────────────────────────────────────────────────────────────────────
// ─── Settings Screen ─────────────────────────────────────────────────────────
function SettingsScreen({ onBack }) {
  const [key, setKey] = React.useState(() => localStorage.getItem("apiKey") || "");
  const [saved, setSaved] = React.useState(false);
  const [show, setShow] = React.useState(false);
  const save = () => { localStorage.setItem("apiKey", key.trim()); setSaved(true); setTimeout(() => setSaved(false), 2000); };
  const L = { fontSize: 11, fontWeight: 700, color: "#AAA", letterSpacing: "0.1em", textTransform: "uppercase", fontFamily: "system-ui", marginBottom: 8, display: "block" };
  return (
    <div style={{ minHeight: "100vh", background: "#F3F4F8", padding: "32px 16px 60px", boxSizing: "border-box", fontFamily: "Georgia, serif" }}>
      <div style={{ maxWidth: 520, margin: "0 auto" }}>
        <button onClick={onBack} style={{ background: "none", border: "none", color: "#5B7FC4", fontSize: 14, cursor: "pointer", fontFamily: "system-ui", fontWeight: 600 }}>← Home</button>
        <h2 style={{ fontSize: 22, margin: "16px 0 6px", color: "#1A1A1A" }}>Settings</h2>
        <p style={{ fontSize: 14, color: "#888", fontFamily: "system-ui", lineHeight: 1.6, margin: "0 0 28px" }}>Add your Anthropic API key to enable AI stuck point suggestions.</p>
        <div style={{ background: "#FFF", borderRadius: 14, padding: "20px", marginBottom: 16 }}>
          <span style={L}>Anthropic API Key</span>
          <p style={{ fontSize: 13, color: "#888", fontFamily: "system-ui", lineHeight: 1.6, margin: "0 0 14px" }}>Stored only on this device. Only used for generating stuck point suggestions.</p>
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            <input type={show ? "text" : "password"} value={key} onChange={e => setKey(e.target.value)} placeholder="sk-ant-api03-..." style={{ flex: 1, border: "1.5px solid #DDD", borderRadius: 8, padding: "10px 12px", fontSize: 14, fontFamily: "system-ui", color: "#333", outline: "none" }} />
            <button onClick={() => setShow(s => !s)} style={{ padding: "10px 12px", borderRadius: 8, border: "1.5px solid #DDD", background: "#FFF", color: "#888", fontSize: 13, cursor: "pointer", fontFamily: "system-ui" }}>{show ? "Hide" : "Show"}</button>
          </div>
          <button onClick={save} disabled={!key.trim()} style={{ width: "100%", padding: "12px", borderRadius: 10, border: "none", background: key.trim() ? (saved ? "#4A9B84" : "#5B7FC4") : "#DDD", color: "#FFF", fontSize: 15, cursor: key.trim() ? "pointer" : "not-allowed", fontFamily: "system-ui", fontWeight: 700 }}>
            {saved ? "✓ Saved" : "Save Key"}
          </button>
        </div>
        <div style={{ background: "#FFF", borderRadius: 14, padding: "18px" }}>
          <span style={L}>How to get your key</span>
          <p style={{ fontSize: 14, fontFamily: "system-ui", color: "#555", lineHeight: 1.8, margin: 0 }}>
            1. Go to <strong>console.anthropic.com</strong><br />
            2. Sign in or create a free account<br />
            3. Click <strong>API Keys</strong> in the sidebar<br />
            4. Click <strong>Create Key</strong>, copy it<br />
            5. Paste it above and tap Save
          </p>
          <p style={{ fontSize: 12, color: "#BBB", fontFamily: "system-ui", marginTop: 12, lineHeight: 1.6 }}>All worksheet data stays on your device. The API key is only used for AI suggestions.</p>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [screen, setScreen] = useState("home");
  const [wsInit, setWsInit] = useState(null);
  const [completedWS, setCompletedWS] = useState(null);
  const [viewingWS, setViewingWS] = useState(null);
  const [recent, setRecent] = useState([]);
  const [spCount, setSpCount] = useState(0);
  const [nextSP, setNextSP] = useState(null);

  const refresh = useCallback(async () => {
    const ws = db.get("worksheets") || [];
    const pts = db.get("stuck-points") || [];
    setRecent(ws); setSpCount(pts.length);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { if (screen === "home") refresh(); }, [screen, refresh]);

  if (nextSP !== null) {
    const sp = nextSP; setNextSP(null);
    return <App key={sp} />;
  }

  const startWS = (sp, logEntry = null) => { setWsInit({ sp, logEntry }); setScreen("worksheet"); };

  const handleComplete = async ({ answers, emotionData, beliefRating, reBeliefRating, patterns, captured, logEntry }) => {
    const id = uid();
    const stuckPoint = answers.stuck_point?.trim() || "";
    const ws = { id, date: new Date().toISOString(), stuckPoint, answers, emotionData, beliefRating, reBeliefRating, patterns, captured };
    const allWs = db.get("worksheets") || [];
    allWs.push({ id, date: ws.date, stuckPoint, beliefBefore: beliefRating, beliefAfter: reBeliefRating });
    db.set("worksheets", allWs);
    db.set(`worksheet:${id}`, ws);
    let pts = db.get("stuck-points") || [];
    if (logEntry) pts = pts.map(p => p.id === logEntry.id ? { ...p, worksheetCount: p.worksheetCount + 1 } : p);
    for (const sp of captured) { if (!pts.some(p => p.text === sp)) pts.push({ id: uid(), text: sp, addedDate: new Date().toISOString(), worksheetCount: 0 }); }
    db.set("stuck-points", pts);
    setCompletedWS(ws);
    setScreen("completion");
  };

  const viewWS = async id => { const ws = db.get(`worksheet:${id}`); setViewingWS(ws); setScreen("ws-detail"); };

  return (
    <>
      {screen === "home" && <HomeScreen onNew={startWS} onHistory={() => setScreen("history")} onLog={() => setScreen("log")} recent={recent} spCount={spCount} />}
      {screen === "worksheet" && <WorksheetScreen key={wsInit?.sp || "new"} initialStuckPoint={wsInit?.sp} logEntry={wsInit?.logEntry} onComplete={handleComplete} onBack={() => setScreen("home")} />}
      {screen === "completion" && completedWS && <CompletionScreen ws={completedWS} onNewWorksheet={sp => startWS(sp)} onHome={() => setScreen("home")} />}
      {screen === "history" && <HistoryScreen onBack={() => setScreen("home")} onView={viewWS} />}
      {screen === "ws-detail" && viewingWS && <WorksheetDetail ws={viewingWS} onBack={() => setScreen("history")} />}
      {screen === "log" && <StuckPointLog onBack={() => setScreen("home")} onStartWorksheet={pt => startWS(pt.text, pt)} />}
    </>
  );
}

const S = {
  label: { fontSize: 11, fontWeight: 700, color: "#AAA", letterSpacing: "0.1em", textTransform: "uppercase", fontFamily: "system-ui", marginBottom: 8, display: "block" },
};
