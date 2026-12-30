"use client";
import { Link } from "@/lib/nav";
import { contact, org } from "@/lib/config";
import { useApp } from "@/lib/store";
import { useStill } from "@/lib/motion";
const write = contact ? <a href={"mailto:" + contact}>{contact}</a> : <span className="sample">(our contact address goes here before launch)</span>;
export function Privacy() {
  const { me } = useApp(), [still, setStill] = useStill();
  return <div className="wrap page pv"><style>{`.pv{max-width:860px}.pv h2{margin:44px 0 12px;font-size:30px;scroll-margin-top:90px}.pv h3{margin:22px 0 4px}.pv ul:not(.jump){list-style:disc;padding-left:20px}.pv li{margin-bottom:5px}.jump{display:flex;flex-wrap:wrap;gap:0 24px}.jump a{display:inline-flex;align-items:center;min-height:44px;font-weight:600}.sw2{display:flex;align-items:center;gap:14px;min-height:56px;margin:0;font-size:18px;cursor:pointer}.sw2 input{appearance:none;width:52px;height:30px;border-radius:15px;background:var(--soft);position:relative;margin:0;cursor:pointer;transition:background .15s}.sw2 input:after{content:"";position:absolute;inset:4px auto 4px 4px;width:22px;border-radius:50%;background:#fff;transition:transform .15s}.sw2 input:checked{background:var(--violet)}.sw2 input:checked:after{transform:translateX(22px)}`}</style>
    <h1>Privacy and accessibility</h1>
    <ul className="jump">{([["accessibility", "Accessibility"], ["under-18", "Under 18"], ["who-sees-what", "Who sees what"], ["what-we-keep", "What we keep"], ["who-we-are", "Who we are"]] as const).map(([id, t]) => <li key={id}><a href={"#" + id} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView(); }}>{t}</a></li>)}</ul>
    <h2 id="accessibility">Accessibility</h2>
    <label className="sw2" htmlFor="motion"><input id="motion" type="checkbox" role="switch" checked={!still} onChange={(e) => setStill(!e.target.checked)} />Moving headlines, seeds and logos on the home page</label>
    <p>If your device is set to reduce motion, they’re already off.</p>
    <p>We build to WCAG 2.1 AA, the standard U.S. state and local governments are held to. The site is built to work with a keyboard, text can be enlarged, and pages have been checked in light and dark. Every school on the map is also in the list below it.</p>
    <p>One thing we can’t fix ourselves: the yearbooks are scanned pictures, kept by another organization, and a screen reader can’t read them.</p>
    <p>If something here doesn’t work for you, tell us and we’ll fix it or get you what you need another way. Write to {write}.</p>
    <h2 id="under-18">If you’re under 18</h2><ul><li>You need to be 13 or older.</li><li>Your profile isn’t shown to anyone: not in search, not on Google, not to other members.</li><li>Adults can’t start a conversation with you. You choose who to ask, from people who offer advice.</li><li>They see your first name and what you wrote. Moderators can read those conversations.</li><li>Wins from the last five years are listed by school, never by name. Claiming one doesn’t change that until you’re 18.</li></ul>
    <p>Parents: write to {write} to see or remove what your child has given us.</p>
    <h2 id="who-sees-what">Who sees what</h2>
    <h3>Everyone</h3><p>If you set your card to “Everyone”: your name, photo, school and class year, work, college, bio, what you’re open to, and your LinkedIn link. Search engines can list it. Turn it off and we ask them to drop it, which can take a few weeks.</p>
    <p>Your varsity letters show there too, with any Far East or Euros medal you’ve claimed.</p>
    <h3>Verified members only</h3><p>The bases you lived on, fun facts, and the state or country you live in. We never ask for a city or a unit. If someone in your household is serving now, leave out anything that says where they’ll be next.</p>
    <h3>The person you write to</h3><p>Your messages, passed on by email or text. Replies come back through us, so neither of you sees the other’s address or number. You can mute or block a conversation, and text STOP to end texts.</p>
    <h3>Moderators</h3><p>Anything you send to prove you went to a school, conversations that involve someone under 18, and conversations that get reported.</p>
    <h2 id="what-we-keep">What we keep</h2>
    <ul><li><b>Documents you send to verify:</b> deleted when a moderator decides. Links to them expire in five minutes.</li><li><b>Sign-ups that aren’t finished:</b> deleted after a week.</li><li><b>Service hours:</b> only you see your record. The person you helped sees an entry when they’re asked to confirm it, and the record never names them.</li><li><b>Everything else:</b> kept until you delete it or your account.</li></ul>
    <p>{me ? <Link href="/account/card">Change or delete your account</Link> : "You can change or delete your account at any time from My card"}. Deleting removes your profile, messages, claims and documents at once.</p>
    <p>No ads, no trackers, and we don’t sell anything. The one cookie keeps you signed in. Your browser also remembers small choices, like the switch above.</p>
    <p>These companies run parts of the site and handle data only to do it: Supabase (database and sign-in), Vercel (hosting), Resend (email), Twilio (texts), Google and LinkedIn (if you sign in with them), and OpenFreeMap (map images).</p>
    <h3>Your name in the archive</h3><p>Older results come from published newspaper stories and can include names. If one is yours and you’d rather it wasn’t here, open it and ask us to take it off. You don’t need an account.</p>
    <h2 id="who-we-are">Who we are</h2><p>{org.long} is independent, built and run by E.J. King alumni. It isn’t part of, endorsed by or paid for by DoDEA (also called DoWEA), the Department of Defense or any military service. DoDEA doesn’t see your data through us or share your records with us.</p>
    <p>Logos belong to their owners. They show where alumni have gone and don’t mean those organizations endorse us.</p></div>;
}
