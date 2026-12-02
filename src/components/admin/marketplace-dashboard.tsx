import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, Bot, CheckCircle2, Loader2, MessageSquare, Package, RefreshCw, Send, ShieldCheck, UserRound, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

const SUPABASE_URL = "https://zdjyumuozxpjglsvvzjm.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_urfYDSk1-aiEHsHPrvnDOw__zd8tNdr";
const SUNSPA_ORGANIZATION_ID = "93182959-ddce-41ac-826f-ffe6dd343e01";

type Product = {
  id: string; sku: string | null; name: string; category: string | null;
  description: string | null; specifications: unknown; selling_price: number | null;
  currency: string | null; selling_price_vat_inclusive: boolean | null; stock_status: string | null;
};
type Conversation = {
  id: string; channel: string; status: string; ai_enabled: boolean;
  last_message_at: string | null; subject: string | null; contact_id: string | null;
};
type ChatMessage = {
  id: string; direction: string; sender_type: string; body: string;
  created_at: string; delivery_status: string | null;
};

async function supabaseRequest(path: string, token: string, init: RequestInit = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const raw = await response.text();
  let payload: unknown = null;
  try { payload = raw ? JSON.parse(raw) : null; } catch { payload = raw; }
  if (!response.ok) {
    const detail = typeof payload === "object" && payload && "message" in payload
      ? String((payload as { message: unknown }).message) : response.statusText;
    throw new Error(detail || `Supabase request failed (${response.status})`);
  }
  return { data: payload, response };
}

function formatPrice(value: number | null, currency: string | null) {
  if (value === null) return "Price to be confirmed";
  return new Intl.NumberFormat("en-ZA", { style: "currency", currency: currency || "ZAR" }).format(value);
}

function formatDate(value: string | null) {
  if (!value) return "No activity yet";
  return new Date(value).toLocaleString("en-ZA", { dateStyle: "medium", timeStyle: "short" });
}

export function MarketplaceDashboard() {
  const [email, setEmail] = useState("nicomonlineza@gmail.com");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState("");
  const [organizationName, setOrganizationName] = useState("SunSpa South Africa");
  const [products, setProducts] = useState<Product[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<string | null>(null);
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactConsent, setContactConsent] = useState(false);
  const [question, setQuestion] = useState("");
  const [reply, setReply] = useState("");
  const [deliveryStatus, setDeliveryStatus] = useState("");
  const [contactCount, setContactCount] = useState<number | null>(null);
  const [tab, setTab] = useState<"overview" | "products" | "tester" | "conversations">("overview");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadWorkspace(accessToken: string) {
    setLoading(true);
    setError("");
    try {
      const membershipPath = `organization_members?select=organization_id,role&organization_id=eq.${SUNSPA_ORGANIZATION_ID}&user_id=eq.${encodeURIComponent((await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${accessToken}` } }).then(r => r.ok ? r.json() : Promise.reject(new Error("Your sign-in session has expired.")))).id)}`;
      const membershipResult = await supabaseRequest(membershipPath, accessToken);
      if (!Array.isArray(membershipResult.data) || membershipResult.data.length === 0) {
        throw new Error("This account is not a member of the SunSpa workspace.");
      }

      const [orgResult, productResult, conversationResult, contactsResult] = await Promise.all([
        supabaseRequest(`organizations?select=id,name&id=eq.${SUNSPA_ORGANIZATION_ID}&is_active=eq.true`, accessToken),
        supabaseRequest(`products?select=id,sku,name,category,description,specifications,selling_price,currency,selling_price_vat_inclusive,stock_status&organization_id=eq.${SUNSPA_ORGANIZATION_ID}&is_active=eq.true&order=name.asc`, accessToken),
        supabaseRequest(`conversations?select=id,channel,status,ai_enabled,last_message_at,subject,contact_id&organization_id=eq.${SUNSPA_ORGANIZATION_ID}&order=last_message_at.desc.nullslast&limit=50`, accessToken),
        supabaseRequest(`sales_contacts?select=id&organization_id=eq.${SUNSPA_ORGANIZATION_ID}`, accessToken),
      ]);
      const orgs = orgResult.data as { id: string; name: string }[];
      if (!orgs?.length) throw new Error("The SunSpa workspace is inactive or unavailable.");
      setOrganizationName(orgs[0].name);
      setProducts((productResult.data as Product[]) ?? []);
      setConversations((conversationResult.data as Conversation[]) ?? []);
      setContactCount(Array.isArray(contactsResult.data) ? contactsResult.data.length : null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the workspace.");
    } finally {
      setLoading(false);
    }
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.msg || data.message || "Sign-in failed. Check your email and password.");
      setToken(data.access_token);
      setUserEmail(data.user?.email || email);
      setPassword("");
      await loadWorkspace(data.access_token);
      setNotice("Secure sign-in successful. SunSpa workspace access verified.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function refreshConversations(accessToken = token) {
    if (!accessToken) return;
    try {
      const result = await supabaseRequest(`conversations?select=id,channel,status,ai_enabled,last_message_at,subject,contact_id&organization_id=eq.${SUNSPA_ORGANIZATION_ID}&order=last_message_at.desc.nullslast&limit=50`, accessToken);
      setConversations((result.data as Conversation[]) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not refresh conversations.");
    }
  }

  async function openConversation(id: string) {
    if (!token) return;
    setSelectedConversation(id);
    setMessages([]);
    try {
      const result = await supabaseRequest(`conversation_messages?select=id,direction,sender_type,body,created_at,delivery_status&organization_id=eq.${SUNSPA_ORGANIZATION_ID}&conversation_id=eq.${id}&order=created_at.asc&limit=100`, token);
      setMessages((result.data as ChatMessage[]) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this conversation.");
    }
  }

  async function sendTest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !question.trim()) return;
    setBusy(true); setError(""); setNotice(""); setReply(""); setDeliveryStatus("");
    try {
      const body: Record<string, unknown> = {
        organization_id: SUNSPA_ORGANIZATION_ID,
        message: question.trim(),
        channel: "website",
        contact_consent: contactConsent,
      };
      if (contactName.trim() || contactEmail.trim() || contactPhone.trim()) {
        const [firstName, ...lastParts] = contactName.trim().split(/\s+/);
        body.contact = {
          first_name: firstName || "",
          last_name: lastParts.join(" "),
          email: contactEmail.trim(),
          phone: contactPhone.trim(),
        };
      }
      if (selectedConversation) body.conversation_id = selectedConversation;
      const response = await fetch(`${SUPABASE_URL}/functions/v1/marketplace-sales`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok || data.error) throw new Error(data.error || "The AI request could not be completed.");
      setReply(data.reply || "");
      setDeliveryStatus(data.delivery || "queued_not_sent");
      setSelectedConversation(data.conversation_id || null);
      setNotice("AI response generated and saved. It has not been sent to a customer.");
      setQuestion("");
      await refreshConversations(token);
      if (data.conversation_id) await openConversation(data.conversation_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The AI request failed.");
    } finally {
      setBusy(false);
    }
  }

  function signOut() {
    setToken(null); setUserEmail(""); setProducts([]); setConversations([]); setMessages([]);
    setSelectedConversation(null); setReply(""); setDeliveryStatus(""); setNotice(""); setError("");
  }

  useEffect(() => {
    if (token && tab === "conversations") void refreshConversations(token);
  }, [tab, token]);

  const selected = conversations.find((item) => item.id === selectedConversation);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">Sales automation</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-[34px]">Marketplace AI</h1>
          <p className="mt-2 text-sm text-muted-foreground">Product knowledge, customer enquiries and AI-assisted sales conversations.</p>
        </div>
        {token && <div className="flex items-center gap-2"><Badge variant="outline" className="border-positive/30 bg-positive-subtle text-positive"><span className="mr-1.5 size-1.5 rounded-full bg-positive" />Connected</Badge><Button variant="outline" size="sm" onClick={signOut}><LogOut className="mr-2 size-3.5" />Sign out</Button></div>}
      </div>

      {!token ? (
        <div className="mx-auto grid max-w-4xl gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <section className="rounded-lg border border-border bg-card/80 p-6 backdrop-blur-xl sm:p-8">
            <div className="mb-5 flex size-11 items-center justify-center rounded-lg bg-primary/10 text-primary"><ShieldCheck className="size-5" /></div>
            <h2 className="text-lg font-semibold text-foreground">Administrator sign in</h2>
            <p className="mt-1 text-sm text-muted-foreground">Use the existing Supabase administrator account to access the SunSpa sales workspace.</p>
            <form onSubmit={signIn} className="mt-6 space-y-4">
              <div className="space-y-2"><label htmlFor="marketplace-email" className="text-xs font-medium text-muted-foreground">Email address</label><Input id="marketplace-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
              <div className="space-y-2"><label htmlFor="marketplace-password" className="text-xs font-medium text-muted-foreground">Password</label><Input id="marketplace-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
              <Button type="submit" className="w-full" disabled={busy}>{busy ? <><Loader2 className="mr-2 size-4 animate-spin" />Signing in…</> : "Sign in securely"}</Button>
            </form>
            <p className="mt-4 text-[11px] text-muted-foreground">Your password is sent directly to Supabase Auth over HTTPS. This dashboard does not store it.</p>
          </section>
          <section className="rounded-lg border border-border/80 bg-surface-quiet/70 p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground"><Bot className="size-4 text-primary" />What this dashboard controls</div>
            <ul className="mt-4 space-y-3 text-xs leading-5 text-muted-foreground">
              <li className="flex gap-2"><Package className="mt-0.5 size-4 shrink-0 text-primary" />SunSpa product catalogue and customer-safe prices.</li>
              <li className="flex gap-2"><MessageSquare className="mt-0.5 size-4 shrink-0 text-primary" />AI-generated replies and saved conversation history.</li>
              <li className="flex gap-2"><UserRound className="mt-0.5 size-4 shrink-0 text-primary" />Optional prospect contact capture and consent status.</li>
              <li className="flex gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />Tenant access checks and human-controlled external sending.</li>
            </ul>
            <div className="mt-5 rounded-md border border-info/20 bg-info-subtle p-3 text-xs leading-5 text-info">External channels are not connected. AI replies are stored for review and are not automatically sent.</div>
          </section>
        </div>
      ) : (
        <>
          <div className="rounded-lg border border-info/20 bg-info-subtle px-4 py-3 text-xs leading-5 text-info">
            <div className="flex items-start gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0" /><div><strong>Safe testing mode.</strong> AI replies are saved in Supabase with queued status. Nothing is sent to Facebook Marketplace, Messenger, Telegram, Gmail or customers. Signed in as {userEmail} · {organizationName}.</div></div>
          </div>
          {error && <div role="alert" className="flex items-start gap-2 rounded-md border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" />{error}</div>}
          {notice && <div className="flex items-start gap-2 rounded-md border border-positive/20 bg-positive-subtle p-3 text-xs text-positive"><CheckCircle2 className="mt-0.5 size-4 shrink-0" />{notice}</div>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[{label:"Active products",value:products.length,icon:Package},{label:"Saved conversations",value:conversations.length,icon:MessageSquare},{label:"Sales contacts",value:contactCount ?? "—",icon:UserRound}].map((item) => <div key={item.label} className="rounded-lg border border-border bg-card/80 p-4"><div className="flex items-center justify-between"><p className="text-xs text-muted-foreground">{item.label}</p><item.icon className="size-4 text-primary" /></div><p className="mt-2 font-display text-2xl font-semibold text-foreground">{item.value}</p></div>)}
          </div>
          <div className="flex flex-wrap gap-2 border-b border-border pb-3">
            {([{id:"overview",label:"Overview"},{id:"products",label:"Product catalogue"},{id:"tester",label:"Test AI assistant"},{id:"conversations",label:"Conversations"}] as const).map((item) => <Button key={item.id} size="sm" variant={tab===item.id?"default":"outline"} onClick={() => setTab(item.id)}>{item.label}</Button>)}
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => token && loadWorkspace(token)} disabled={loading}><RefreshCw className={`mr-2 size-3.5 ${loading?"animate-spin":""}`} />Refresh</Button>
          </div>

          {tab === "overview" && <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-lg border border-border bg-card/80 p-5"><h2 className="text-sm font-semibold text-foreground">Workspace health</h2><div className="mt-4 space-y-3 text-xs"><div className="flex items-center justify-between"><span className="text-muted-foreground">Supabase authentication</span><Badge className="bg-positive-subtle text-positive">Verified</Badge></div><div className="flex items-center justify-between"><span className="text-muted-foreground">Organisation membership</span><Badge className="bg-positive-subtle text-positive">Verified</Badge></div><div className="flex items-center justify-between"><span className="text-muted-foreground">Product catalogue</span><Badge className="bg-positive-subtle text-positive">{products.length} active</Badge></div><div className="flex items-center justify-between"><span className="text-muted-foreground">Customer channels</span><Badge variant="outline">Not connected</Badge></div></div></section>
            <section className="rounded-lg border border-border bg-card/80 p-5"><h2 className="text-sm font-semibold text-foreground">Next development steps</h2><ol className="mt-3 list-decimal space-y-2 pl-4 text-xs leading-5 text-muted-foreground"><li>Add verified SunSpa FAQs, delivery and warranty information.</li><li>Test product recommendations and price accuracy.</li><li>Connect HubSpot for CRM synchronisation.</li><li>Connect approved messaging channels after testing.</li></ol></section>
          </div>}

          {tab === "products" && <section className="rounded-lg border border-border bg-card/80 p-5"><div className="mb-4 flex items-center justify-between"><div><h2 className="text-sm font-semibold text-foreground">SunSpa product catalogue</h2><p className="mt-1 text-xs text-muted-foreground">Customer-facing product information only. Internal cost prices are excluded.</p></div><Badge variant="outline">{products.length} active</Badge></div><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{products.map((product) => <article key={product.id} className="rounded-md border border-border bg-surface-quiet/70 p-4"><div className="flex items-start justify-between gap-2"><h3 className="text-sm font-semibold text-foreground">{product.name}</h3><Badge variant="outline" className="shrink-0 text-[10px]">{product.sku || "No SKU"}</Badge></div><p className="mt-1 text-[11px] text-muted-foreground">{product.category || "Uncategorised"}</p><p className="mt-3 font-display text-lg font-semibold text-primary">{formatPrice(product.selling_price, product.currency)}{product.selling_price_vat_inclusive === true ? <span className="ml-1 text-[10px] font-normal text-muted-foreground">VAT incl.</span> : product.selling_price_vat_inclusive === false ? <span className="ml-1 text-[10px] font-normal text-muted-foreground">VAT excl.</span> : null}</p><p className="mt-2 text-xs leading-5 text-muted-foreground">{product.description || "No description entered."}</p><p className="mt-3 text-[10px] text-muted-foreground">Stock status: {product.stock_status || "To be confirmed"}</p></article>)}</div>{products.length===0&&<p className="py-8 text-center text-xs text-muted-foreground">No active products were found.</p>}</section>}

          {tab === "tester" && <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
            <section className="rounded-lg border border-border bg-card/80 p-5"><h2 className="text-sm font-semibold text-foreground">Customer enquiry simulator</h2><p className="mt-1 text-xs text-muted-foreground">Test the same AI sales function that will later support connected channels.</p><form onSubmit={sendTest} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5"><label className="text-[11px] text-muted-foreground" htmlFor="marketplace-contact-name">Customer name</label><Input id="marketplace-contact-name" value={contactName} onChange={e=>setContactName(e.target.value)} placeholder="Optional" /></div><div className="space-y-1.5"><label className="text-[11px] text-muted-foreground" htmlFor="marketplace-contact-email">Email</label><Input id="marketplace-contact-email" type="email" value={contactEmail} onChange={e=>setContactEmail(e.target.value)} placeholder="Optional" /></div></div>
              <div className="space-y-1.5"><label className="text-[11px] text-muted-foreground" htmlFor="marketplace-contact-phone">Phone number</label><Input id="marketplace-contact-phone" value={contactPhone} onChange={e=>setContactPhone(e.target.value)} placeholder="Optional" /></div>
              <div className="space-y-1.5"><label className="text-[11px] text-muted-foreground" htmlFor="marketplace-question">Customer message</label><Textarea id="marketplace-question" value={question} onChange={e=>setQuestion(e.target.value)} required maxLength={6000} rows={4} placeholder="For example: What is the difference between the MSPA Nest and Vito?" /></div>
              <label className="flex items-center gap-2 text-[11px] text-muted-foreground"><input type="checkbox" checked={contactConsent} onChange={e=>setContactConsent(e.target.checked)} className="accent-primary" />The customer has explicitly consented to follow-up contact.</label>
              <Button type="submit" disabled={busy || !question.trim()}>{busy?<Loader2 className="mr-2 size-4 animate-spin"/>:<Send className="mr-2 size-4"/>}Generate AI reply</Button>
            </form></section>
            <section className="rounded-lg border border-border bg-card/80 p-5"><div className="flex items-center gap-2"><Bot className="size-4 text-primary"/><h2 className="text-sm font-semibold text-foreground">AI response</h2></div>{reply?<><div className="mt-4 rounded-md border border-primary/20 bg-primary/5 p-4 text-sm leading-6 text-foreground whitespace-pre-wrap">{reply}</div><p className="mt-3 text-[11px] text-muted-foreground">Delivery status: {deliveryStatus} · Not sent externally.</p></>:<p className="mt-4 rounded-md border border-dashed border-border p-6 text-center text-xs text-muted-foreground">Your AI-generated reply will appear here.</p>}</section>
          </div>}

          {tab === "conversations" && <div className="grid gap-4 xl:grid-cols-[0.8fr_1.2fr]">
            <section className="rounded-lg border border-border bg-card/80 p-4"><div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold text-foreground">Recent conversations</h2><Badge variant="outline">{conversations.length}</Badge></div><div className="space-y-2">{conversations.map((conversation)=><button key={conversation.id} onClick={()=>void openConversation(conversation.id)} className={`w-full rounded-md border p-3 text-left transition-colors ${selectedConversation===conversation.id?"border-primary bg-primary/5":"border-border bg-surface-quiet/60 hover:border-primary/40"}`}><p className="text-xs font-medium text-foreground">{conversation.subject || "Sales enquiry"}</p><p className="mt-1 text-[10px] text-muted-foreground">{conversation.channel} · {conversation.status} · {conversation.ai_enabled?"AI enabled":"AI paused"}</p><p className="mt-1 text-[10px] text-muted-foreground">{formatDate(conversation.last_message_at)}</p></button>)}{conversations.length===0&&<p className="py-8 text-center text-xs text-muted-foreground">No saved conversations yet.</p>}</div></section>
            <section className="rounded-lg border border-border bg-card/80 p-4"><div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold text-foreground">Conversation messages</h2><span className="text-[10px] text-muted-foreground">{selected?"Selected conversation":"Choose a conversation"}</span></div><div className="max-h-[520px] space-y-3 overflow-y-auto rounded-md border border-border bg-surface-quiet/50 p-3">{messages.map((message)=><div key={message.id} className={`max-w-[88%] rounded-md border p-3 text-xs leading-5 ${message.direction==="inbound"?"mr-auto border-border bg-card":"ml-auto border-primary/20 bg-primary/5"}`}><div className="mb-1 flex items-center justify-between gap-3 text-[10px] text-muted-foreground"><span>{message.sender_type}</span><span>{message.delivery_status || message.direction}</span></div><p className="whitespace-pre-wrap">{message.body}</p><p className="mt-2 text-[9px] text-muted-foreground">{formatDate(message.created_at)}</p></div>)}{messages.length===0&&<p className="py-10 text-center text-xs text-muted-foreground">Select a conversation to view its history.</p>}</div></section>
          </div>}
        </>
      )}
      {error && !token && <div role="alert" className="mt-4 flex items-start gap-2 rounded-md border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" />{error}</div>}
    </div>
  );
}
