import { useDeferredValue, useEffect, useState, type FormEvent } from "react";
import { onAuthStateChanged, signInAnonymously } from "firebase/auth";

import "./App.css";
import { appConfig } from "./lib/config";
import { auth } from "./lib/clients";
import {
  deleteDashboardItem,
  fetchStorageAssets,
  subscribeToCollection,
  togglePublished,
  updateReviewDecision,
} from "./lib/data";
import type {
  CollectionName,
  DashboardItem,
  ReviewStatus,
  StorageAsset,
} from "./lib/types";

type TabKey = "reports" | "stories" | "storage";
type ViewMode = "dashboard" | "authority";

type AuthorityUnit = {
  id: string;
  name: string;
  location: string;
  summary: string;
};

type AuthorityDepartment = {
  id: string;
  label: string;
  description: string;
  badge: string;
  units: AuthorityUnit[];
};

const KERALA_POLICE_HEADQUARTERS: AuthorityUnit[] = [
  {
    id: "state-police-headquarters",
    name: "State Police Headquarters",
    location: "Thiruvananthapuram",
    summary: "State-level coordination desk for urgent law-enforcement escalation.",
  },
  {
    id: "thiruvananthapuram-city-police",
    name: "Thiruvananthapuram City Police Headquarters",
    location: "Thiruvananthapuram",
    summary: "City command desk for incidents reported inside the capital limits.",
  },
  {
    id: "kollam-district-police",
    name: "Kollam District Police Headquarters",
    location: "Kollam",
    summary: "District routing point for coastal and south-central case follow-up.",
  },
  {
    id: "pathanamthitta-district-police",
    name: "Pathanamthitta District Police Headquarters",
    location: "Pathanamthitta",
    summary: "District escalation point for Pathanamthitta reports.",
  },
  {
    id: "alappuzha-district-police",
    name: "Alappuzha District Police Headquarters",
    location: "Alappuzha",
    summary: "District routing point for Alappuzha field response teams.",
  },
  {
    id: "kottayam-district-police",
    name: "Kottayam District Police Headquarters",
    location: "Kottayam",
    summary: "District command point for Kottayam and nearby reports.",
  },
  {
    id: "idukki-district-police",
    name: "Idukki District Police Headquarters",
    location: "Painavu",
    summary: "District police desk for hill-region reports and follow-up.",
  },
  {
    id: "kochi-city-police",
    name: "Kochi City Police Headquarters",
    location: "Kochi",
    summary: "Urban response desk for city incidents and evidence handoff.",
  },
  {
    id: "thrissur-city-police",
    name: "Thrissur City Police Headquarters",
    location: "Thrissur",
    summary: "City escalation point for Thrissur-based reporting.",
  },
  {
    id: "palakkad-district-police",
    name: "Palakkad District Police Headquarters",
    location: "Palakkad",
    summary: "District coordination desk for eastern Kerala reports.",
  },
  {
    id: "malappuram-district-police",
    name: "Malappuram District Police Headquarters",
    location: "Malappuram",
    summary: "District desk for high-volume case routing in Malappuram.",
  },
  {
    id: "kozhikode-city-police",
    name: "Kozhikode City Police Headquarters",
    location: "Kozhikode",
    summary: "City desk for Kozhikode urban investigations and escalation.",
  },
  {
    id: "wayanad-district-police",
    name: "Wayanad District Police Headquarters",
    location: "Kalpetta",
    summary: "District escalation point for Wayanad field cases.",
  },
  {
    id: "kannur-city-police",
    name: "Kannur City Police Headquarters",
    location: "Kannur",
    summary: "Northern city desk for immediate enforcement routing.",
  },
  {
    id: "kasaragod-district-police",
    name: "Kasaragod District Police Headquarters",
    location: "Kasaragod",
    summary: "District coordination desk for far-north Kerala cases.",
  },
];

const AUTHORITY_DIRECTORY: AuthorityDepartment[] = [
  {
    id: "police",
    label: "Police",
    badge: "Law Enforcement",
    description:
      "Route the case to police command. Once selected, only Kerala police headquarters are shown for final routing.",
    units: KERALA_POLICE_HEADQUARTERS,
  },
  {
    id: "child-helpline",
    label: "Child Helpline",
    badge: "Child Safety",
    description:
      "Use child protection routing for cases involving minors, guardianship risk, or emergency welfare intervention.",
    units: [
      {
        id: "childline-state-desk",
        name: "State Childline Coordination Desk",
        location: "Thiruvananthapuram",
        summary: "Primary statewide escalation desk for urgent child-safety reports.",
      },
      {
        id: "childline-central-region",
        name: "Central Kerala Childline Desk",
        location: "Ernakulam",
        summary: "Regional child-protection routing for central Kerala districts.",
      },
      {
        id: "childline-north-region",
        name: "North Kerala Childline Desk",
        location: "Kozhikode",
        summary: "Regional desk for northern district coordination and referrals.",
      },
      {
        id: "district-child-protection-unit",
        name: "District Child Protection Unit",
        location: "Nearest district office",
        summary: "District-level handoff for local welfare and field intervention.",
      },
    ],
  },
  {
    id: "women-helpline",
    label: "Women Helpline",
    badge: "Women Safety",
    description:
      "Use this route for gender-based harm, domestic violence, or emergency assistance requests.",
    units: [
      {
        id: "women-state-control-room",
        name: "Women Helpline State Control Room",
        location: "Thiruvananthapuram",
        summary: "State-level women safety desk for urgent triage and escalation.",
      },
      {
        id: "vanitha-cell-kochi",
        name: "Vanitha Cell Regional Desk",
        location: "Kochi",
        summary: "Regional routing for central Kerala case support and follow-up.",
      },
      {
        id: "women-safety-north",
        name: "North Kerala Women Safety Desk",
        location: "Kozhikode",
        summary: "Regional escalation point for northern district safety reports.",
      },
      {
        id: "district-women-protection-officer",
        name: "District Women Protection Officer",
        location: "Nearest district office",
        summary: "District-level handoff for local intervention and protection services.",
      },
    ],
  },
  {
    id: "narcotics-control",
    label: "Narcotics Control",
    badge: "Anti Drug",
    description:
      "Use narcotics routing when the report relates to trafficking, distribution, possession networks, or substance hotspots.",
    units: [
      {
        id: "excise-intelligence-hq",
        name: "Excise Intelligence Headquarters",
        location: "Thiruvananthapuram",
        summary: "State intelligence desk for high-priority narcotics case review.",
      },
      {
        id: "narcotics-central-zone",
        name: "Central Kerala Narcotics Desk",
        location: "Ernakulam",
        summary: "Regional routing for Kochi and central district enforcement coordination.",
      },
      {
        id: "narcotics-north-zone",
        name: "North Kerala Narcotics Desk",
        location: "Kozhikode",
        summary: "Regional desk for northern district narcotics escalation.",
      },
      {
        id: "district-anti-narcotic-cell",
        name: "District Anti Narcotic Special Action Force",
        location: "Nearest district office",
        summary: "District-level action unit for local raids and field verification.",
      },
    ],
  },
  {
    id: "cyber-crime-cell",
    label: "Cyber Crime Cell",
    badge: "Digital Crime",
    description:
      "Use this route for online exploitation, extortion, identity fraud, or evidence that requires digital forensics.",
    units: [
      {
        id: "cyber-operations-hq",
        name: "Cyber Operations Headquarters",
        location: "Thiruvananthapuram",
        summary: "State cyber investigation desk for urgent digital evidence review.",
      },
      {
        id: "kochi-cyber-police-station",
        name: "Kochi Cyber Police Station",
        location: "Kochi",
        summary: "Central Kerala cyber unit for rapid investigation routing.",
      },
      {
        id: "kozhikode-cyber-police-station",
        name: "Kozhikode Cyber Police Station",
        location: "Kozhikode",
        summary: "Northern cyber desk for evidence preservation and follow-up.",
      },
      {
        id: "district-cyber-helpdesk",
        name: "District Cyber Helpdesk",
        location: "Nearest district office",
        summary: "Local digital complaint desk when field jurisdiction is known.",
      },
    ],
  },
  {
    id: "district-collector-office",
    label: "District Collector Office",
    badge: "Civil Administration",
    description:
      "Use district administration routing for welfare coordination, rehabilitation support, or urgent interdepartmental action.",
    units: [
      {
        id: "collectorate-thiruvananthapuram",
        name: "Collectorate",
        location: "Thiruvananthapuram",
        summary: "District administration desk for the capital region.",
      },
      {
        id: "collectorate-ernakulam",
        name: "Collectorate",
        location: "Ernakulam",
        summary: "District coordination point for Ernakulam and Kochi-based cases.",
      },
      {
        id: "collectorate-kozhikode",
        name: "Collectorate",
        location: "Kozhikode",
        summary: "District administration desk for north-central routing.",
      },
      {
        id: "collectorate-kannur",
        name: "Collectorate",
        location: "Kannur",
        summary: "District desk for northern civil administration follow-up.",
      },
    ],
  },
];

const getWhatsAppNumber = (rawNumber: string) => {
  const digitsOnly = rawNumber.replace(/\D/g, "");

  if (digitsOnly.length === 10) {
    return `91${digitsOnly}`;
  }

  return digitsOnly;
};

const statusToneMap: Record<ReviewStatus, string> = {
  pending: "status-pill pending",
  approved: "status-pill approved",
  rejected: "status-pill rejected",
  unknown: "status-pill unknown",
};

const formatFileSize = (value: number) => {
  if (!value) {
    return "Unknown size";
  }

  if (value < 1024) {
    return `${value} B`;
  }

  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }

  if (value < 1024 * 1024 * 1024) {
    return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  }

  return `${(value / (1024 * 1024 * 1024)).toFixed(1)} GB`;
};

const isPreviewableImage = (value: string) => value.includes("image");
const isPreviewableVideo = (value: string) => value.includes("video");

const MediaPreview = ({
  fileType,
  mediaUrl,
  title,
  onOpen,
}: {
  fileType: string;
  mediaUrl?: string;
  title: string;
  onOpen: (fileType: string, mediaUrl: string, title: string) => void;
}) => {
  if (!mediaUrl) {
    return (
      <div className="media-placeholder">
        No media URL detected for this record.
      </div>
    );
  }

  if (isPreviewableImage(fileType)) {
    return (
      <button
        className="media-button"
        type="button"
        onClick={() => onOpen(fileType, mediaUrl, title)}
      >
        <img className="media-preview" src={mediaUrl} alt={title} />
      </button>
    );
  }

  if (isPreviewableVideo(fileType)) {
    return (
      <button
        className="media-button"
        type="button"
        onClick={() => onOpen(fileType, mediaUrl, title)}
      >
        <video className="media-preview" src={mediaUrl} preload="metadata" />
      </button>
    );
  }

  return (
    <button
      className="media-link"
      type="button"
      onClick={() => onOpen(fileType, mediaUrl, title)}
    >
      Open file asset
    </button>
  );
};

const FullscreenPreview = ({
  fileType,
  mediaUrl,
  title,
  onClose,
}: {
  fileType: string;
  mediaUrl: string;
  title: string;
  onClose: () => void;
}) => {
  return (
    <div className="preview-overlay" role="dialog" aria-modal="true">
      <div className="preview-shell">
        <div className="preview-toolbar">
          <strong>{title}</strong>
          <div className="preview-actions">
            <a href={mediaUrl} target="_blank" rel="noreferrer">
              Open in new tab
            </a>
            <button
              className="secondary-button"
              type="button"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>

        <div className="preview-content">
          {isPreviewableImage(fileType) ? (
            <img className="preview-media" src={mediaUrl} alt={title} />
          ) : null}
          {isPreviewableVideo(fileType) ? (
            <video
              className="preview-media"
              src={mediaUrl}
              controls
              autoPlay
              preload="metadata"
            />
          ) : null}
          {!isPreviewableImage(fileType) && !isPreviewableVideo(fileType) ? (
            <iframe className="preview-frame" src={mediaUrl} title={title} />
          ) : null}
        </div>
      </div>
      <button
        className="preview-backdrop"
        type="button"
        aria-label="Close preview"
        onClick={onClose}
      />
    </div>
  );
};

function App() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [authError, setAuthError] = useState("");
  const [reports, setReports] = useState<DashboardItem[]>([]);
  const [stories, setStories] = useState<DashboardItem[]>([]);
  const [storageAssets, setStorageAssets] = useState<StorageAsset[]>([]);
  const [activeTab, setActiveTab] = useState<TabKey>("reports");
  const [statusFilter, setStatusFilter] = useState<"all" | ReviewStatus>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [dataError, setDataError] = useState("");
  const [storageError, setStorageError] = useState("");
  const [storageLoading, setStorageLoading] = useState(false);
  const [actionState, setActionState] = useState<Record<string, string>>({});
  const [previewItem, setPreviewItem] = useState<{
    fileType: string;
    mediaUrl: string;
    title: string;
  } | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("dashboard");
  const [selectedReport, setSelectedReport] = useState<DashboardItem | null>(null);
  const [selectedAuthorityId, setSelectedAuthorityId] = useState<string | null>(null);
  const [selectedAuthorityUnitId, setSelectedAuthorityUnitId] =
    useState<string | null>(null);

  useEffect(() => {
    const savedAuth = window.sessionStorage.getItem("healtrack-admin-auth");
    if (savedAuth === "true") {
      setIsAuthenticated(true);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseReady(Boolean(user));
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !firebaseReady) {
      return undefined;
    }

    const unsubReports = subscribeToCollection(
      "reports",
      setReports,
      setDataError,
    );
    const unsubStories = subscribeToCollection(
      "stories",
      setStories,
      setDataError,
    );

    void loadStorageAssets();

    return () => {
      unsubReports();
      unsubStories();
    };
  }, [firebaseReady, isAuthenticated]);

  const loadStorageAssets = async () => {
    setStorageLoading(true);
    setStorageError("");

    try {
      const items = await fetchStorageAssets();
      setStorageAssets(items);
    } catch (error) {
      setStorageError(
        error instanceof Error
          ? error.message
          : "Failed to load Supabase storage assets.",
      );
    } finally {
      setStorageLoading(false);
    }
  };

  const handleLogin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (
      email.trim().toLowerCase() === appConfig.adminEmail.toLowerCase() &&
      password === appConfig.adminPassword
    ) {
      setAuthError("");

      void signInAnonymously(auth)
        .then(() => {
          window.sessionStorage.setItem("healtrack-admin-auth", "true");
          setIsAuthenticated(true);
        })
        .catch((error: unknown) => {
          if (error instanceof Error) {
            if (error.message.includes("auth/admin-restricted-operation")) {
              setAuthError(
                "Firebase anonymous sign-in is disabled. Enable Anonymous auth in Firebase Authentication to fetch Firestore data with the current rules.",
              );
            } else {
              setAuthError(error.message);
            }
          } else {
            setAuthError("Firebase session setup failed.");
          }
        });

      return;
    }

    setAuthError("Invalid admin email or password.");
  };

  const handleLogout = () => {
    window.sessionStorage.removeItem("healtrack-admin-auth");
    setIsAuthenticated(false);
    setEmail("");
    setPassword("");
  };

  const updateActionState = (key: string, value?: string) => {
    setActionState((current) => {
      const next = { ...current };

      if (value) {
        next[key] = value;
      } else {
        delete next[key];
      }

      return next;
    });
  };

  const handleStatusUpdate = async (
    collectionName: CollectionName,
    itemId: string,
    status: Exclude<ReviewStatus, "unknown">,
  ) => {
    const actionKey = `${collectionName}-${itemId}-status`;
    updateActionState(actionKey, "Saving review...");

    try {
      await updateReviewDecision(collectionName, itemId, status);
      updateActionState(actionKey);
    } catch (error) {
      updateActionState(
        actionKey,
        error instanceof Error
          ? error.message
          : "Failed to update review status.",
      );
    }
  };

  const handlePublishToggle = async (
    collectionName: CollectionName,
    itemId: string,
    nextPublished: boolean,
  ) => {
    const actionKey = `${collectionName}-${itemId}-publish`;
    updateActionState(
      actionKey,
      nextPublished ? "Publishing..." : "Unpublishing...",
    );

    try {
      await togglePublished(collectionName, itemId, nextPublished);
      updateActionState(actionKey);
    } catch (error) {
      updateActionState(
        actionKey,
        error instanceof Error
          ? error.message
          : "Failed to update publish state.",
      );
    }
  };

  const handleReportToAuthority = async (itemId: string) => {
    const reportItem = reports.find((item) => item.id === itemId) ?? null;
    setSelectedReport(reportItem);
    setSelectedAuthorityId(null);
    setSelectedAuthorityUnitId(null);
    setViewMode("authority");
  };

  const selectedAuthority =
    AUTHORITY_DIRECTORY.find((item) => item.id === selectedAuthorityId) ?? null;
  const selectedAuthorityUnit =
    selectedAuthority?.units.find((item) => item.id === selectedAuthorityUnitId) ??
    null;

  const handleConfirmAuthorityReport = async () => {
    if (!selectedReport || !selectedAuthority || !selectedAuthorityUnit) {
      return;
    }

    const actionKey = `reports-${selectedReport.id}-authority`;
    updateActionState(actionKey, "Preparing authority handoff...");

    try {
      const whatsappNumber = getWhatsAppNumber("8138960267");
      const message = [
        `HealTrack case escalation`,
        `Authority: ${selectedAuthority.label}`,
        `Desk: ${selectedAuthorityUnit.name}`,
        `Desk location: ${selectedAuthorityUnit.location}`,
        `Report: ${selectedReport.title}`,
        `Description: ${selectedReport.description}`,
        `Reported from: ${selectedReport.location}`,
        `Reporter identity: withheld for privacy`,
        selectedReport.mediaUrl
          ? `Evidence: ${selectedReport.mediaUrl}`
          : "Evidence: Not available",
      ].join("\n");

      const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
      window.open(whatsappUrl, "_blank", "noopener,noreferrer");
      setViewMode("dashboard");
      setSelectedReport(null);
      setSelectedAuthorityId(null);
      setSelectedAuthorityUnitId(null);
      updateActionState(actionKey);
    } catch (error) {
      updateActionState(
        actionKey,
        error instanceof Error
          ? error.message
          : "Failed to open WhatsApp handoff.",
      );
    }
  };

  const handleBackToDashboard = () => {
    setViewMode("dashboard");
    setSelectedReport(null);
    setSelectedAuthorityId(null);
    setSelectedAuthorityUnitId(null);
  };

  const handleDeleteItem = async (
    collectionName: CollectionName,
    itemId: string,
  ) => {
    const actionKey = `${collectionName}-${itemId}-delete`;
    updateActionState(actionKey, "Deleting item...");

    try {
      await deleteDashboardItem(collectionName, itemId);
      updateActionState(actionKey);
    } catch (error) {
      updateActionState(
        actionKey,
        error instanceof Error ? error.message : "Failed to delete item.",
      );
    }
  };

  const allItems = activeTab === "reports" ? reports : stories;
  const filteredItems = allItems.filter((item) => {
    const matchesStatus =
      statusFilter === "all" || item.status === statusFilter;
    const query = deferredSearchQuery.trim().toLowerCase();

    if (!query) {
      return matchesStatus;
    }

    const haystack = [
      item.title,
      item.description,
      item.uploader,
      item.userId,
      item.storagePath ?? "",
      item.location,
    ]
      .join(" ")
      .toLowerCase();

    return matchesStatus && haystack.includes(query);
  });

  const pendingReports = reports.filter(
    (item) => item.status === "pending",
  ).length;
  const approvedReports = reports.filter(
    (item) => item.status === "approved",
  ).length;
  const publishedStories = stories.filter((item) => item.published).length;
  const liveStories = stories.length;

  if (!isAuthenticated) {
    return (
      <main className="login-shell">
        <section className="login-layout">
          <article className="login-showcase panel-surface">
            <div className="login-showcase-copy">
              <p className="eyebrow">HealTrack Command Center</p>
              <h1>Review cases, escalate faster, and keep every handoff clear.</h1>
              <p className="login-copy">
                The panel now uses a staged authority workflow, clearer moderation
                surfaces, and a stronger visual hierarchy for daily operations.
              </p>
            </div>

            <div className="showcase-metrics">
              <div className="showcase-card accent-card amber">
                <span>Case routing</span>
                <strong>3-step handoff</strong>
                <p>Authority, office, and location stay visible before send-off.</p>
              </div>
              <div className="showcase-card accent-card teal">
                <span>Media review</span>
                <strong>Instant preview</strong>
                <p>Evidence opens inline so admins can verify before escalation.</p>
              </div>
              <div className="showcase-card accent-card blue">
                <span>Ops layout</span>
                <strong>New visual system</strong>
                <p>Dashboard, storage, and escalation now share the same UI language.</p>
              </div>
            </div>
          </article>

          <section className="login-panel panel-surface">
            <p className="eyebrow">Admin access</p>
            <h2>Sign in to the moderation console.</h2>
            <p className="login-copy compact-copy">
              This login unlocks the dashboard and opens the Firebase session
              needed for Firestore reads under the current rules.
            </p>

            <form className="login-form" onSubmit={handleLogin}>
              <label>
                <span>Admin email</span>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="admin@gmail.com"
                  autoComplete="username"
                />
              </label>

              <label>
                <span>Password</span>
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter admin password"
                  autoComplete="current-password"
                />
              </label>

              {authError ? <p className="form-error">{authError}</p> : null}

              <button className="primary-button" type="submit">
                Sign in to dashboard
              </button>
            </form>
          </section>
        </section>
      </main>
    );
  }

  if (viewMode === "authority" && selectedReport) {
    const authorityActionMessage =
      actionState[`reports-${selectedReport.id}-authority`] ?? "";

    return (
      <main className="app-shell authority-shell">
        <section className="authority-page">
          <div className="authority-header panel-surface">
            <div>
              <p className="eyebrow">Case Escalation</p>
              <h1>Route this case through a staged authority selector.</h1>
              <p className="hero-copy">
                Pick one authority first. After that, the rest stay hidden until
                you change the selection. The second step works the same way for
                the selected office or headquarters.
              </p>
            </div>

            <button
              className="ghost-button"
              type="button"
              onClick={handleBackToDashboard}
            >
              Back to dashboard
            </button>
          </div>

          <section className="authority-layout">
            <article className="authority-card authority-report-card panel-surface">
              <div className="card-topline">
                <span className="collection-tag">Report</span>
                <span className={statusToneMap[selectedReport.status]}>
                  {selectedReport.status}
                </span>
              </div>

              <div className="content-header">
                <h2>{selectedReport.title}</h2>
                <span className="created-pill">{selectedReport.createdAtLabel}</span>
              </div>

              <p className="content-description authority-description">
                {selectedReport.description}
              </p>

              <div className="content-meta-grid authority-meta-grid">
                <div className="meta-card">
                  <span className="meta-label">Uploader</span>
                  <strong className="meta-value">{selectedReport.uploader}</strong>
                </div>
                <div className="meta-card">
                  <span className="meta-label">Email</span>
                  <strong className="meta-value">{selectedReport.userId}</strong>
                </div>
                <div className="meta-card meta-card-wide">
                  <span className="meta-label">Reported From</span>
                  <strong className="meta-value">{selectedReport.location}</strong>
                </div>
              </div>

              <MediaPreview
                fileType={selectedReport.fileType}
                mediaUrl={selectedReport.mediaUrl}
                title={selectedReport.title}
                onOpen={(fileType, mediaUrl, title) =>
                  setPreviewItem({ fileType, mediaUrl, title })
                }
              />
            </article>

            <article className="authority-card authority-department-card panel-surface">
              <div className="selector-header">
                <div>
                  <span className="section-kicker">Step 1</span>
                  <h2>Select authority</h2>
                </div>
                {selectedAuthority ? (
                  <button
                    className="mini-ghost-button"
                    type="button"
                    onClick={() => {
                      setSelectedAuthorityId(null);
                      setSelectedAuthorityUnitId(null);
                    }}
                  >
                    Change authority
                  </button>
                ) : null}
              </div>

              {!selectedAuthority ? (
                <div className="selection-grid">
                  {AUTHORITY_DIRECTORY.map((department) => (
                    <button
                      key={department.id}
                      className="selection-card"
                      type="button"
                      onClick={() => {
                        setSelectedAuthorityId(department.id);
                        setSelectedAuthorityUnitId(null);
                      }}
                    >
                      <span className="selection-badge">{department.badge}</span>
                      <strong>{department.label}</strong>
                      <p>{department.description}</p>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="selection-focus-card">
                  <span className="selection-badge">{selectedAuthority.badge}</span>
                  <strong>{selectedAuthority.label}</strong>
                  <p>{selectedAuthority.description}</p>
                </div>
              )}

              <div className="selector-header selector-header-tight">
                <div>
                  <span className="section-kicker">Step 2</span>
                  <h2>Select office or headquarters</h2>
                </div>
                {selectedAuthorityUnit ? (
                  <button
                    className="mini-ghost-button"
                    type="button"
                    onClick={() => setSelectedAuthorityUnitId(null)}
                  >
                    Change office
                  </button>
                ) : null}
              </div>

              {!selectedAuthority ? (
                <div className="selection-placeholder">
                  Choose an authority first to reveal its office list.
                </div>
              ) : !selectedAuthorityUnit ? (
                <div className="selection-grid compact-grid">
                  {selectedAuthority.units.map((unit) => (
                    <button
                      key={unit.id}
                      className="selection-card unit-card"
                      type="button"
                      onClick={() => setSelectedAuthorityUnitId(unit.id)}
                    >
                      <span className="selection-badge">{unit.location}</span>
                      <strong>{unit.name}</strong>
                      <p>{unit.summary}</p>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="selection-focus-card final-selection-card">
                  <span className="selection-badge">{selectedAuthorityUnit.location}</span>
                  <strong>{selectedAuthorityUnit.name}</strong>
                  <p>{selectedAuthorityUnit.summary}</p>
                </div>
              )}

              <div className="authority-summary-grid">
                <div className="summary-panel">
                  <span className="meta-label">WhatsApp destination</span>
                  <strong className="summary-value">8138960267</strong>
                </div>
                <div className="summary-panel privacy-panel">
                  <span className="meta-label">Privacy mode</span>
                  <strong className="summary-value">
                    Reporter identity excluded from escalation
                  </strong>
                </div>
                <div className="summary-panel">
                  <span className="meta-label">Selected authority</span>
                  <strong className="summary-value">
                    {selectedAuthority?.label ?? "Waiting for selection"}
                  </strong>
                </div>
                <div className="summary-panel">
                  <span className="meta-label">Selected office</span>
                  <strong className="summary-value">
                    {selectedAuthorityUnit?.name ?? "Waiting for selection"}
                  </strong>
                </div>
                <div className="summary-panel">
                  <span className="meta-label">Office location</span>
                  <strong className="summary-value">
                    {selectedAuthorityUnit?.location ?? "Waiting for selection"}
                  </strong>
                </div>
              </div>

              <div className="authority-actions">
                <button
                  className="authority-button"
                  type="button"
                  onClick={handleConfirmAuthorityReport}
                  disabled={!selectedAuthority || !selectedAuthorityUnit}
                >
                  Report via WhatsApp
                </button>
                <button
                  className="secondary-button"
                  type="button"
                  onClick={handleBackToDashboard}
                >
                  Cancel
                </button>
              </div>

              {authorityActionMessage ? (
                <p className="action-message">{authorityActionMessage}</p>
              ) : null}
            </article>
          </section>
        </section>

        {previewItem ? (
          <FullscreenPreview
            fileType={previewItem.fileType}
            mediaUrl={previewItem.mediaUrl}
            title={previewItem.title}
            onClose={() => setPreviewItem(null)}
          />
        ) : null}
      </main>
    );
  }

  return (
    <main className="app-shell">
      <section className="dashboard-hero-grid">
        <article className="hero-panel panel-surface">
          <div>
            <p className="eyebrow">HealTrack Operations</p>
            <h1>Moderate sensitive submissions with a cleaner command view.</h1>
            <p className="hero-copy">
              Firestore powers report and story moderation. Supabase supplies
              the underlying media evidence so admins can validate what users
              actually uploaded before pushing anything forward.
            </p>
          </div>

          <div className="hero-actions">
            <button
              className="ghost-button"
              type="button"
              onClick={loadStorageAssets}
            >
              {storageLoading ? "Refreshing storage..." : "Refresh storage assets"}
            </button>
            <button
              className="secondary-button"
              type="button"
              onClick={handleLogout}
            >
              Sign out
            </button>
          </div>
        </article>

        <aside className="ops-rail panel-surface">
          <span className="section-kicker">Live overview</span>
          <div className="ops-metric-row">
            <span>Pending reports</span>
            <strong>{pendingReports}</strong>
          </div>
          <div className="ops-metric-row">
            <span>Approved reports</span>
            <strong>{approvedReports}</strong>
          </div>
          <div className="ops-metric-row">
            <span>Stories in review</span>
            <strong>{liveStories}</strong>
          </div>
          <div className="ops-metric-row">
            <span>Storage assets</span>
            <strong>{storageAssets.length}</strong>
          </div>
        </aside>
      </section>

      <section className="stats-grid">
        <article className="stat-card accent-card amber panel-surface">
          <span>Pending reports</span>
          <strong>{pendingReports}</strong>
          <p>Needs moderation before any escalation or follow-up.</p>
        </article>

        <article className="stat-card accent-card teal panel-surface">
          <span>Published stories</span>
          <strong>{publishedStories}</strong>
          <p>Visible in the app when the client filters on published items.</p>
        </article>

        <article className="stat-card accent-card blue panel-surface">
          <span>Storage assets</span>
          <strong>{storageAssets.length}</strong>
          <p>Current files detected across both Supabase buckets.</p>
        </article>
      </section>

      {(dataError || storageError) && (
        <section className="error-banner panel-surface">
          {dataError ? <p>Firestore: {dataError}</p> : null}
          {storageError ? <p>Supabase: {storageError}</p> : null}
        </section>
      )}

      <section className="toolbar panel-surface">
        <div className="tab-row segmented-tabs">
          <button
            className={activeTab === "reports" ? "tab-button active" : "tab-button"}
            type="button"
            onClick={() => setActiveTab("reports")}
          >
            Reports
          </button>
          <button
            className={activeTab === "stories" ? "tab-button active" : "tab-button"}
            type="button"
            onClick={() => setActiveTab("stories")}
          >
            Success Stories
          </button>
          <button
            className={activeTab === "storage" ? "tab-button active" : "tab-button"}
            type="button"
            onClick={() => setActiveTab("storage")}
          >
            Storage Browser
          </button>
        </div>

        {activeTab !== "storage" ? (
          <div className="filter-row">
            <input
              className="search-input"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search by title, uploader, location, user id, or storage path"
            />

            <select
              className="status-select"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as "all" | ReviewStatus)
              }
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="unknown">Unknown</option>
            </select>
          </div>
        ) : null}
      </section>

      {activeTab === "storage" ? (
        <section className="storage-grid">
          {storageAssets.map((asset) => (
            <article className="storage-card panel-surface" key={asset.id}>
              <div className="storage-meta">
                <span className="storage-badge">{asset.bucket}</span>
                <strong>{asset.name}</strong>
                <p>{asset.path}</p>
              </div>

              <div className="storage-details">
                <span>{formatFileSize(asset.size)}</span>
                <span>
                  {asset.updatedAt
                    ? new Date(asset.updatedAt).toLocaleString()
                    : "Unknown update time"}
                </span>
              </div>

              {asset.publicUrl ? (
                <a
                  className="media-link"
                  href={asset.publicUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open storage asset
                </a>
              ) : (
                <div className="media-placeholder">No preview URL available.</div>
              )}
            </article>
          ))}

          {!storageAssets.length && !storageLoading ? (
            <article className="empty-card panel-surface">
              <h2>No storage assets found.</h2>
              <p>
                Check the bucket names, policies, or whether the anon key can
                list objects.
              </p>
            </article>
          ) : null}
        </section>
      ) : (
        <section className="content-grid">
          {filteredItems.map((item) => {
            const actionMessage =
              actionState[`${item.collection}-${item.id}-status`] ??
              actionState[`${item.collection}-${item.id}-publish`] ??
              actionState[`${item.collection}-${item.id}-authority`] ??
              actionState[`${item.collection}-${item.id}-delete`];

            return (
              <article className="content-card panel-surface" key={item.id}>
                <div className="card-topline">
                  <span className="collection-tag">{item.collection}</span>
                  <div className="status-group">
                    <span className={statusToneMap[item.status]}>{item.status}</span>
                    <span
                      className={
                        item.published ? "publish-pill live" : "publish-pill idle"
                      }
                    >
                      {item.published ? "Live in app" : "Hidden from app"}
                    </span>
                  </div>
                </div>

                <div className="content-header">
                  <h2>{item.title}</h2>
                  <span className="created-pill">{item.createdAtLabel}</span>
                </div>

                <p className="content-description">{item.description}</p>

                <div className="content-meta-grid">
                  <div className="meta-card">
                    <span className="meta-label">Uploader</span>
                    <strong className="meta-value">{item.uploader}</strong>
                  </div>
                  <div className="meta-card">
                    <span className="meta-label">Email</span>
                    <strong className="meta-value">{item.userId}</strong>
                  </div>
                  <div className="meta-card meta-card-wide">
                    <span className="meta-label">Reported From</span>
                    <strong className="meta-value">{item.location}</strong>
                  </div>
                </div>

                <MediaPreview
                  fileType={item.fileType}
                  mediaUrl={item.mediaUrl}
                  title={item.title}
                  onOpen={(fileType, mediaUrl, title) =>
                    setPreviewItem({ fileType, mediaUrl, title })
                  }
                />

                <div className="action-row">
                  {item.collection === "reports" ? (
                    <>
                      <button
                        className="authority-button"
                        type="button"
                        onClick={() => handleReportToAuthority(item.id)}
                      >
                        Report to authority
                      </button>
                      <button
                        className="reject-button"
                        type="button"
                        onClick={() =>
                          handleStatusUpdate(item.collection, item.id, "rejected")
                        }
                      >
                        Reject
                      </button>
                      <button
                        className="delete-button"
                        type="button"
                        onClick={() => handleDeleteItem(item.collection, item.id)}
                      >
                        Delete
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        className="approve-button"
                        type="button"
                        onClick={() =>
                          handleStatusUpdate(item.collection, item.id, "approved")
                        }
                      >
                        Approve
                      </button>
                      <button
                        className="reject-button"
                        type="button"
                        onClick={() =>
                          handleStatusUpdate(item.collection, item.id, "rejected")
                        }
                      >
                        Reject
                      </button>
                      <button
                        className="publish-button"
                        type="button"
                        onClick={() =>
                          handlePublishToggle(
                            item.collection,
                            item.id,
                            !item.published,
                          )
                        }
                      >
                        {item.published ? "Unpublish from app" : "Push to app"}
                      </button>
                    </>
                  )}
                </div>

                {actionMessage ? <p className="action-message">{actionMessage}</p> : null}

                <details className="raw-data">
                  <summary>Raw Firestore data</summary>
                  <pre>{JSON.stringify(item.raw, null, 2)}</pre>
                </details>
              </article>
            );
          })}

          {!filteredItems.length ? (
            <article className="empty-card panel-surface">
              <h2>No matching {activeTab}.</h2>
              <p>
                Try a different search term or status filter, or check whether
                Firestore has data.
              </p>
            </article>
          ) : null}
        </section>
      )}

      {previewItem ? (
        <FullscreenPreview
          fileType={previewItem.fileType}
          mediaUrl={previewItem.mediaUrl}
          title={previewItem.title}
          onClose={() => setPreviewItem(null)}
        />
      ) : null}
    </main>
  );
}

export default App;
