import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  ArrowUpRight,
  BadgeCheck,
  Blocks,
  Check,
  ChevronRight,
  ClipboardCheck,
  Cloud,
  Copy,
  Download,
  FileCheck2,
  FilePlus2,
  Fingerprint,
  History,
  LayoutDashboard,
  LockKeyhole,
  Menu,
  QrCode,
  Search,
  ShieldCheck,
  UploadCloud,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { QRCodeSVG } from "qrcode.react";

type DocStatus = "Registered" | "Verified" | "Modified" | "Unknown";
type DocumentRecord = {
  id: string;
  title: string;
  holder: string;
  type: string;
  issued: string;
  hash: string;
  fullHash?: string;
  status: DocStatus;
  verified: string;
  issuer?: string;
};

const initialDocs: DocumentRecord[] = [
  { id: "TD-2026-00482", title: "Advanced Diploma Certificate", holder: "Nethmi Perera", type: "Education", issued: "18 Sep 2026", hash: "a98c...e210", status: "Registered", verified: "Today, 09:42" },
  { id: "TD-2026-00481", title: "Business Registration", holder: "Lanka Harvest (Pvt) Ltd", type: "Business", issued: "12 Sep 2026", hash: "7bf2...91ad", status: "Registered", verified: "Today, 08:18" },
  { id: "TD-2026-00480", title: "Land Ownership Extract", holder: "Kavindu Fernando", type: "Land & property", issued: "10 Sep 2026", hash: "31aa...c09f", status: "Registered", verified: "Yesterday, 16:05" },
  { id: "TD-2026-00479", title: "Professional License", holder: "Dr. S. Jayawardena", type: "Professional", issued: "06 Sep 2026", hash: "0f4d...2a98", status: "Registered", verified: "Yesterday, 14:32" },
];

const navItems = [
  { label: "Overview", icon: LayoutDashboard, path: "/" },
  { label: "Upload certificate", icon: FilePlus2, path: "/upload" },
  { label: "Verify document", icon: ShieldCheck, path: "/verify" },
  { label: "Verification history", icon: History, path: "/history" },
];

function shortHash(input: string) {
  return `${input.slice(0, 4)}...${input.slice(-4)}`;
}

function StatusBadge({ status }: { status: DocStatus }) {
  const styles = {
    Registered: "status registered",
    Verified: "status verified",
    Modified: "status modified",
    Unknown: "status unknown",
  };
  return <span className={styles[status]}><span className="status-dot" />{status}</span>;
}

function QrVisual({ value }: { value: string }) {
  return <div className="qr-code" aria-label="Scannable TrustDoc verification QR code"><QRCodeSVG value={value} size={220} level="H" includeMargin /></div>;
}

export default function Home() {
  const [location, navigate] = useLocation();
  const [docs, setDocs] = useState<DocumentRecord[]>(() => {
    try {
      const saved = localStorage.getItem("trustdoc:registered-documents");
      const customDocs = saved ? JSON.parse(saved) as DocumentRecord[] : [];
      return [...initialDocs, ...customDocs.filter(doc => !initialDocs.some(seed => seed.id === doc.id))];
    } catch { return initialDocs; }
  });
  const [selectedDoc, setSelectedDoc] = useState(initialDocs[0]);
  const [verifyId, setVerifyId] = useState("");
  const [verifyResult, setVerifyResult] = useState<DocumentRecord | null>(null);
  const [verifyFile, setVerifyFile] = useState<File | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [fileName, setFileName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [documentType, setDocumentType] = useState("Advanced Diploma");
  const [holderName, setHolderName] = useState("Demo certificate holder");
  const [issueDate, setIssueDate] = useState("2026-10-25");
  const [issuingAuthority, setIssuingAuthority] = useState("Department of Examinations");
  const fileRef = useRef<HTMLInputElement>(null);
  const verifyFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem("trustdoc-prototype-records", JSON.stringify(docs));
    } catch {
      toast.error("Could not save records", { description: "Browser storage may be full or unavailable." });
    }
  }, [docs]);

  const active = location === "/" ? "Overview" : navItems.find(item => item.path === location)?.label ?? "Overview";
  const verifiedCount = docs.filter(doc => doc.status === "Verified").length;
  const modifiedCount = docs.filter(doc => doc.status === "Modified").length;

  const hashFile = async (file: File) => {
    const buffer = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, "0")).join("");
  };

  const handleFile = async (file?: File) => {
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      toast.error("File is too large", { description: "Choose a PDF, PNG or JPG file up to 10 MB." });
      if (fileRef.current) fileRef.current.value = "";
      return;
    }

    setFileName(file.name);
    setUploading(true);

    let hash: string;
    try {
      hash = await hashFile(file);
    } catch {
      setUploading(false);
      toast.error("Hash generation failed", { description: "The browser could not read this file. Please try another file." });
      return;
    }

    const newDoc: DocumentRecord = {
      id: `TD-2026-${String(483 + docs.length - initialDocs.length).padStart(5, "0")}`,
      title: documentType + " Certificate",
      holder: holderName.trim() || "Not provided",
      type: documentType,
      issued: issueDate ? new Date(issueDate + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "Not provided",
      issuer: issuingAuthority.trim() || "Not provided",
      hash: shortHash(hash),
      fullHash: hash,
      status: "Registered",
      verified: "Just now",
    };
    setDocs(current => [newDoc, ...current]);
    setSelectedDoc(newDoc);
    setUploading(false);
    toast.success("Document registered", { description: `Reference: ${newDoc.id}. SHA-256 fingerprint created; verify with the same file to check integrity.` });
  };

  const runVerification = async (id: string) => {
    const trimmedId = id.trim();
    const record = docs.find(doc => doc.id.toLowerCase() === trimmedId.toLowerCase());

    // Case 1: ID එක database එකේ නැහැ → Unknown
    if (!record) {
      setVerifyResult({
        id: trimmedId || "UNKNOWN",
        title: "No matching record",
        holder: "—",
        type: "—",
        issued: "—",
        hash: "—",
        status: "Unknown",
        verified: "Just now",
      });
      toast.error("Unknown document", { description: "No record found for this ID." });
      return;
    }

    setSelectedDoc(record);

    // Finding a reference is not the same as checking the file's integrity.
    if (!verifyFile) {
      setVerifyResult({ ...record, status: "Registered" });
      toast.info("Reference found", { description: "Upload the document file to compare its SHA-256 fingerprint." });
      return;
    }

    // Sample seed records do not contain a trusted original digest.
    if (!record.fullHash) {
      setVerifyResult({ ...record, status: "Registered" });
      toast.info("Reference found", { description: "This demo record has no trusted original hash to compare against." });
      return;
    }

    setVerifying(true);
    try {
      const uploadedHash = await hashFile(verifyFile);
      const isMatch = uploadedHash === record.fullHash;

      setVerifyResult({
        ...record,
        status: isMatch ? "Verified" : "Modified",
        verified: "Just now",
      });

      if (isMatch) {
        toast.success("Fingerprint matched", { description: "The uploaded file matches the fingerprint registered in this prototype." });
      } else {
        toast.error("Fingerprint mismatch", { description: "The file's fingerprint differs from the registered fingerprint." });
      }
    } catch {
      toast.error("Verification failed", { description: "Could not read the uploaded file." });
    } finally {
      setVerifying(false);
    }
  };

  const verificationUrl = window.location.origin + "/?verify=" + encodeURIComponent(selectedDoc.id);

  const copyId = () => {
    navigator.clipboard?.writeText(selectedDoc.id);
    toast.success("Verification ID copied");
  };

  const copyVerificationLink = () => {
    navigator.clipboard?.writeText(verificationUrl);
    toast.success("Verification link copied");
  };

  const downloadQr = () => {
    const svg = document.querySelector(".qr-code svg");
    if (!(svg instanceof SVGSVGElement)) {
      toast.error("QR code is not ready yet.");
      return;
    }
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const source = new XMLSerializer().serializeToString(clone);
    const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = "TrustDoc-" + selectedDoc.id + "-QR.svg";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    toast.success("QR code downloaded as SVG.");
  };

  useEffect(() => {
    try {
      const customDocs = docs.filter(doc => !initialDocs.some(seed => seed.id === doc.id));
      localStorage.setItem("trustdoc:registered-documents", JSON.stringify(customDocs));
    } catch { toast.error("Could not save this demo record in this browser."); }
  }, [docs]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reference = params.get("verify") ?? params.get("ref");
    if (!reference) return;
    setVerifyId(reference);
    void runVerification(reference);
    window.history.replaceState({}, "", "/verify");
    if (location !== "/verify") navigate("/verify");
  }, [location]);

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? "mobile-open" : ""}`}>
        <div className="brand-lockup"><div className="brand-mark"><LockKeyhole size={18} /></div><div><strong>TrustDoc</strong><span>PUBLIC RECORDS / 01</span></div></div>
        <div className="workspace-label">ADMIN WORKSPACE</div>
        <nav>{navItems.map(item => <Link key={item.path} href={item.path} onClick={() => setMobileNav(false)} className={`nav-item ${active === item.label ? "active" : ""}`}><item.icon size={17} /><span>{item.label}</span>{active === item.label && <ChevronRight className="nav-chevron" size={15} />}</Link>)}</nav>
        <div className="sidebar-bottom"><div className="ledger-card"><div className="eyebrow"><Blocks size={14} /> LEDGER STATUS</div><strong>Simulation active</strong><span>Hash-linked audit trail</span><div className="ledger-line"><i /><i /><i /><i /><i /><i /><i /></div></div><div className="user-card"><div className="avatar">AR</div><div><strong>Amara Raj</strong><span>Records administrator</span></div><span className="online-dot" /></div></div>
      </aside>
      {mobileNav && <button className="scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}
      <main className="main-content">
        <header className="topbar"><button className="menu-button" onClick={() => setMobileNav(true)}><Menu size={20} /></button><div className="breadcrumb"><span>TrustDoc</span><ChevronRight size={14} /><strong>{active}</strong></div><div className="topbar-actions"><span className="secure-pill"><span className="pulse" /> Secure session</span><button className="icon-button"><Search size={18} /></button><div className="avatar small">AR</div></div></header>
        <div className="page-wrap">
          <section className="page-heading"><div><p className="eyebrow accent">FRIDAY, 25 OCTOBER 2026</p><h1>{active === "Overview" ? <>Good morning, Amara<span className="heading-period">.</span></> : active}</h1><p className="subheading">{active === "Overview" ? "A clear record of what has been issued, checked, and changed." : active === "Upload certificate" ? "Register a certificate and create its evidence trail." : active === "Verify document" ? "Check a government document against its registered fingerprint." : "Every verification attempt, in one auditable place."}</p></div><div className="heading-actions"><button className="button secondary" onClick={() => navigate("/verify")}><QrCode size={16} /> Scan / verify</button><button className="button primary" onClick={() => navigate("/upload")}><UploadCloud size={16} /> Upload document</button></div></section>

          {active === "Overview" && <>
            <section className="stat-grid"><div className="stat-card"><div className="stat-icon blue"><FileCheck2 size={18} /></div><span className="stat-label">Registered documents</span><strong>{docs.length.toString().padStart(2, "0")}</strong><span className="stat-note up">↗ 12.4% <em>vs last month</em></span></div><div className="stat-card"><div className="stat-icon green"><BadgeCheck size={18} /></div><span className="stat-label">Verified records</span><strong>{verifiedCount.toString().padStart(2, "0")}</strong><span className="stat-note up">↗ 8.2% <em>vs last month</em></span></div><div className="stat-card"><div className="stat-icon amber"><ClipboardCheck size={18} /></div><span className="stat-label">Files checked</span><strong>{docs.filter(doc => doc.status === "Verified" || doc.status === "Modified").length.toString().padStart(2, "0")}</strong><span className="stat-note"><em>Based on current record status</em></span></div><div className="stat-card"><div className="stat-icon red"><Fingerprint size={18} /></div><span className="stat-label">Attention needed</span><strong>{modifiedCount.toString().padStart(2, "0")}</strong><span className="stat-note down">↗ Review required</span></div></section>
            <section className="dashboard-grid"><div className="panel recent-panel"><div className="panel-head"><div><p className="eyebrow">LIVE REGISTER</p><h2>Recent documents</h2></div><Link href="/history" className="text-link">View full history <ArrowUpRight size={14} /></Link></div><div className="table-wrap"><table><thead><tr><th>DOCUMENT</th><th>HOLDER</th><th>ISSUED</th><th>STATUS</th><th /></tr></thead><tbody>{docs.slice(0, 4).map(doc => <tr key={doc.id} onClick={() => { setSelectedDoc(doc); navigate("/verify"); }}><td><div className="doc-cell"><div className="doc-icon"><FileCheck2 size={16} /></div><div><strong>{doc.title}</strong><span>{doc.id}</span></div></div></td><td>{doc.holder}</td><td>{doc.issued}</td><td><StatusBadge status={doc.status} /></td><td><ChevronRight size={16} className="row-arrow" /></td></tr>)}</tbody></table></div></div><div className="panel trust-panel"><div className="panel-head"><div><p className="eyebrow">INTEGRITY LAYER</p><h2>Trust signals</h2></div><ShieldCheck className="panel-head-icon" size={20} /></div><div className="trust-score"><div className="score-ring"><strong>{docs.length.toString().padStart(2, "0")}</strong><span>records</span></div><div><strong>Prototype register</strong><p>Sample records and browser-only demo entries; not an official registry.</p></div></div><div className="signal-list"><div><span className="signal-dot mint" /> Matched files <strong>{verifiedCount}</strong></div><div><span className="signal-dot blue-dot" /> Registered records <strong>{docs.filter(doc => doc.status === "Registered").length}</strong></div><div><span className="signal-dot amber-dot" /> Pending review <strong>{modifiedCount} record</strong></div></div><div className="disclosure"><Blocks size={15} /><span><strong>Blockchain-inspired prototype</strong> — ledger entries are simulated for demonstration.</span></div></div></section>
          </>}

          {active === "Upload certificate" && <section className="content-grid"><div className="panel form-panel"><div className="panel-head"><div><p className="eyebrow">NEW REGISTRATION</p><h2>Add a certificate</h2></div><FilePlus2 className="panel-head-icon" size={20} /></div><div className="upload-zone" onClick={() => fileRef.current?.click()}><input ref={fileRef} type="file" hidden accept=".pdf,.png,.jpg,.jpeg" onChange={event => handleFile(event.target.files?.[0])} />{uploading ? <div className="spinner" /> : <div className="upload-icon"><UploadCloud size={23} /></div>}<strong>{uploading ? "Creating evidence trail..." : fileName || "Drop a document here"}</strong><span>{uploading ? "Calculating SHA-256 fingerprint" : "PDF, PNG or JPG up to 10 MB"}</span><button className="button secondary small" type="button">Browse files</button></div><div className="form-divider"><span>DOCUMENT DETAILS</span></div><div className="form-grid"><label>Document type<select value={documentType} onChange={event => setDocumentType(event.target.value)}><option>Advanced Diploma</option><option>Business Registration</option><option>Land Ownership Extract</option><option>Professional License</option><option>Degree Certificate</option></select></label><label>Holder name<input value={holderName} onChange={event => setHolderName(event.target.value)} /></label><label>Issue date<input type="date" value={issueDate} onChange={event => setIssueDate(event.target.value)} /></label><label>Issuing authority<input value={issuingAuthority} onChange={event => setIssuingAuthority(event.target.value)} /></label></div><button className="button primary wide" onClick={() => fileRef.current?.click()}><Fingerprint size={16} /> Select file & generate hash</button></div><div className="panel explainer-panel"><div className="mini-icon mint-bg"><Fingerprint size={18} /></div><h3>What happens next?</h3><p>TrustDoc generates a unique SHA-256 fingerprint for the original file. The fingerprint, not the private document content, becomes the integrity reference.</p><div className="step-list"><div><b>01</b><span><strong>Hash</strong> Create a digital fingerprint.</span></div><div><b>02</b><span><strong>Register</strong> Link the record to a ledger entry.</span></div><div><b>03</b><span><strong>Verify</strong> Share a public QR reference.</span></div></div></div></section>}

          {active === "Verify document" && <section className="content-grid verify-layout">
            <div className="panel verify-panel">
              <div className="panel-head"><div><p className="eyebrow">PUBLIC CHECK</p><h2>Verify a document</h2></div><ShieldCheck className="panel-head-icon" size={20} /></div>
              <p className="panel-intro">Enter the unique verification ID and upload the document file to compare its fingerprint with the registered record.</p>
              <div className="verify-input">
                <Search size={18} />
                <input value={verifyId} onChange={event => setVerifyId(event.target.value)} placeholder="e.g. TD-2026-00482" onKeyDown={event => event.key === "Enter" && runVerification(verifyId)} />
                <button className="button primary" onClick={() => runVerification(verifyId)} disabled={verifying}>{verifying ? "Verifying..." : "Verify now"}</button>
              </div>

              <div className="upload-zone compact" onClick={() => verifyFileRef.current?.click()} style={{ marginTop: "1rem", cursor: "pointer" }}>
                <input ref={verifyFileRef} type="file" hidden accept=".pdf,.png,.jpg,.jpeg" onChange={event => setVerifyFile(event.target.files?.[0] ?? null)} />
                <div className="upload-icon"><UploadCloud size={20} /></div>
                <strong>{verifyFile?.name ?? "Upload the document to compare"}</strong>
                <span>{verifyFile ? "Ready for hash comparison" : "Optional — needed to detect modifications"}</span>
                {verifyFile && (
                  <button
                    className="button secondary small"
                    type="button"
                    onClick={event => { event.stopPropagation(); setVerifyFile(null); if (verifyFileRef.current) verifyFileRef.current.value = ""; }}
                  >
                    Remove file
                  </button>
                )}
              </div>

              <div className="demo-hint"><span>Try a reference lookup</span><button onClick={() => { setVerifyId("TD-2026-00482"); runVerification("TD-2026-00482"); }}>Sample record A</button><button onClick={() => { setVerifyId("TD-2026-00480"); runVerification("TD-2026-00480"); }}>Sample record B</button><button onClick={() => { setVerifyId("TD-2026-00000"); runVerification("TD-2026-00000"); }}>Unknown ID</button></div>

              {verifyResult ? <div className={`result-card ${verifyResult.status.toLowerCase()}`}>
                <div className="result-top">
                  <div className="result-symbol">{verifyResult.status === "Verified" || verifyResult.status === "Registered" ? <Check size={25} /> : <XCircle size={25} />}</div>
                  <div>
                    <span className="eyebrow">VERIFICATION RESULT</span>
                    <h3>{verifyResult.status === "Registered" ? "Reference found — file not checked" : verifyResult.status === "Verified" ? "File fingerprint matched" : verifyResult.status === "Modified" ? "File fingerprint does not match" : "Document not recognised"}</h3>
                    <p>{verifyResult.status === "Registered" ? "A record exists for this ID, but authenticity has not been checked. Upload the candidate file to compare its SHA-256 fingerprint." : verifyResult.status === "Verified" ? "The uploaded file fingerprint matches the registered file fingerprint." : verifyResult.status === "Modified" ? "The ID exists, but the uploaded file fingerprint differs from the registered fingerprint." : "No record exists for the supplied verification ID."}</p>
                  </div>
                </div>
                <div className="result-meta">
                  <div><span>REFERENCE</span><strong>{verifyResult.id}</strong></div>
                  <div><span>HOLDER</span><strong>{verifyResult.holder}</strong></div>
                  <div><span>REGISTERED HASH</span><strong>{verifyResult.fullHash ? verifyResult.hash : "Not available"}</strong></div>
                </div>
                <div className="registered-details"><div><span>REGISTERED DOCUMENT</span><strong>{verifyResult.title}</strong></div><div><span>DOCUMENT TYPE</span><strong>{verifyResult.type}</strong></div><div><span>ISSUING AUTHORITY</span><strong>{verifyResult.issuer ?? "Not recorded in sample data"}</strong></div><div><span>ISSUE DATE</span><strong>{verifyResult.issued}</strong></div></div><p className="details-note">Compare these registered details with the printed certificate. TrustDoc does not automatically extract and validate text from the uploaded PDF.</p>
                <div className="result-footer"><span><span className="status-dot" /> Checked just now</span><button className="text-link" onClick={copyId}><Copy size={14} /> Copy reference</button></div>
              </div> : <div className="empty-result"><QrCode size={25} /><strong>Awaiting a document reference</strong><span>A verification result will appear here with the matching evidence trail.</span></div>}
            </div>
            <div className="panel qr-panel"><p className="eyebrow">LIVE QR VERIFICATION</p><h2>{selectedDoc.id}</h2><QrVisual value={verificationUrl} /><strong>Scan with a phone camera</strong><span className="qr-caption">Opens the TrustDoc verification page for this reference. The QR code is a locator, not proof of authenticity.</span><button className="button secondary wide" onClick={copyVerificationLink}><Copy size={15} /> Copy verification link</button><button className="button secondary wide" onClick={downloadQr}><Download size={15} /> Download QR code (SVG)</button><button className="button secondary wide" onClick={copyId}><Fingerprint size={15} /> Copy document reference</button></div>
          </section>}

          {active === "Verification history" && <section className="panel history-panel"><div className="panel-head"><div><p className="eyebrow">AUDIT TRAIL</p><h2>Verification history</h2></div><div className="history-filter">All outcomes <ChevronRight size={14} /></div></div><div className="history-list">{[...docs, ...docs.slice(0, 2)].map((doc, index) => <div className="history-row" key={`${doc.id}-${index}`}><div className={`history-icon ${doc.status.toLowerCase()}`}>{doc.status === "Verified" ? <Check size={17} /> : <X size={17} />}</div><div className="history-main"><strong>{doc.id}</strong><span>{doc.title} · {index % 2 ? "QR scan" : "ID lookup"}</span></div><StatusBadge status={doc.status} /><div className="history-time">{index === 0 ? "Just now" : doc.verified}</div><ChevronRight size={16} className="row-arrow" /></div>)}</div></section>}
        </div>
      </main>
    </div>
  );
}