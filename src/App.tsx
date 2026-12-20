import {
  ArrowDownUp,
  ArrowLeft,
  ArrowUpRight,
  BookmarkPlus,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  CircleAlert,
  Clock3,
  Code2,
  ContactRound,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileDown,
  FileUp,
  Inbox,
  ListTree,
  LoaderCircle,
  LockKeyhole,
  MapPin,
  MessageCircle,
  Pencil,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Tags,
  Trash2,
  UploadCloud,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import foundersTwoWayScreenshot from '../screenshots/founders-two-way.png'
import linkedInDataPrivacyScreenshot from '../screenshots/linkedin-export-01-data-privacy.png'
import linkedInRequestArchiveScreenshot from '../screenshots/linkedin-export-02-request-archive.png'
import networkOverviewScreenshot from '../screenshots/network-overview-privacy.png'
import relationshipDetailScreenshot from '../screenshots/relationship-detail-privacy.png'
import { trackValidationEvent } from './analytics'
import {
  type ArchiveData,
  type Connection,
  type ConversationStatus,
  conversationCountsFor,
  matchesRoleFilters,
  parseLinkedInArchive,
  ROLE_FILTER_CATEGORIES,
  type RoleFilterCategory,
  statsFor,
} from './data'
import { createDemoData, createDemoWorkspace } from './demo'
import { HighlightedText, MessageContent } from './message-content'
import { countMessageMatches, messageMatchesSearch, normalizeSearchQuery, textMatchesSearch } from './message-search'
import { holdFocusIn, useModalDialog } from './modal'
import {
  matchesOutreachActivity,
  OUTREACH_ACTIVITY_LABELS,
  OUTREACH_ACTIVITY_OPTIONS,
  OUTREACH_STATUS_LABELS,
  OUTREACH_STATUS_OPTIONS,
  type OutreachActivityFilter,
  type OutreachStatus,
  type OutreachStatusFilter,
} from './outreach'
import { personCardToCopyText } from './person-card-copy'
import { createPrivacyAliases, DEFAULT_PRIVACY_MODE, type PrivacyAliases, personPresentation } from './privacy'
import { countQuickQuestionMatches, QUICK_QUESTIONS, type QuickQuestion } from './quick-questions'
import {
  LAST_DIRECTION_FILTER_LABELS,
  LAST_DIRECTION_FILTER_OPTIONS,
  type LastDirectionFilter,
  MESSAGE_DEPTH_FILTER_LABELS,
  MESSAGE_DEPTH_FILTER_OPTIONS,
  type MessageDepthFilter,
  matchesLastDirectionFilter,
  matchesMessageDepthFilter,
  matchesRecencyFilter,
  matchesRelationshipFilters,
  matchesThreadCountFilter,
  RECENCY_FILTER_LABELS,
  RECENCY_FILTER_OPTIONS,
  type RecencyFilter,
  THREAD_COUNT_FILTER_LABELS,
  THREAD_COUNT_FILTER_OPTIONS,
  type ThreadCountFilter,
} from './relationship-filters'
import {
  DEFAULT_RESULT_BATCH_SIZE,
  nextVisibleResultCount,
  parseResultBatchSize,
  RESULT_BATCH_SIZES,
  type ResultBatchSize,
} from './result-batching'
import { lockDocumentScroll } from './scroll-lock'
import {
  buildShortlistRows,
  type ShortlistColumn,
  type ShortlistRow,
  shortlistColumns,
  shortlistToCopyText,
  shortlistToCsv,
  shortlistToMarkdown,
} from './shortlist'
import { type WaitlistSource, waitlistUrl } from './validation'
import {
  type AnnotationDraft,
  attachArchive,
  countAnnotations,
  createSavedShortlist,
  createWorkspace,
  deleteSavedShortlist,
  LEGACY_LOCATION_STORAGE_KEY,
  mergeWorkspaces,
  migrateLegacyLocations,
  type PersonAnnotation,
  parseWorkspaceFile,
  renameSavedShortlist,
  type SavedShortlist,
  serializeWorkspace,
  updatePersonAnnotation,
  WORKSPACE_STORAGE_KEY,
  type WorkspaceFile,
} from './workspace'

const CREATOR_LINKEDIN_URL = 'https://www.linkedin.com/in/alexanderkadyrov/'
const CREATOR_SITE_URL = 'https://alexkadyrov.com/'
const CREATOR_GITHUB_URL = 'https://github.com/gruz0'
const SAY42_URL = 'https://say42.com/?utm_source=linkedin-relationship-navigator&utm_medium=footer'
const LINKEDIN_DOWNLOAD_HELP_URL = 'https://www.linkedin.com/help/linkedin/answer/a1339364'

type ConversationFilter = ConversationStatus | 'all' | 'any'
type LocationFilter = 'all' | 'unknown' | string
type SortMode = 'connected' | 'contacted' | 'activity' | 'messages' | 'name'

const conversationLabels: Record<ConversationStatus, string> = {
  'two-way': 'Two-way',
  outbound: 'Outbound only',
  inbound: 'Inbound only',
  none: 'No messages found',
}

const conversationFilterOptions: Array<[ConversationFilter, string]> = [
  ['all', 'All connections'],
  ['any', 'Any message'],
  ['two-way', 'Two-way'],
  ['outbound', 'Outbound only'],
  ['inbound', 'Inbound only'],
  ['none', 'No messages found'],
]

const conversationFilterLabels = Object.fromEntries(conversationFilterOptions) as Record<ConversationFilter, string>

function loadWorkspace(data: ArchiveData): WorkspaceFile {
  let workspace = createWorkspace(data)
  try {
    const saved = localStorage.getItem(WORKSPACE_STORAGE_KEY)
    if (saved) workspace = attachArchive(parseWorkspaceFile(saved), data)
  } catch {
    // A broken local copy must not prevent the user from opening their archive.
  }
  try {
    workspace = migrateLegacyLocations(workspace, localStorage.getItem(LEGACY_LOCATION_STORAGE_KEY))
    localStorage.setItem(WORKSPACE_STORAGE_KEY, serializeWorkspace(workspace))
    localStorage.removeItem(LEGACY_LOCATION_STORAGE_KEY)
  } catch {
    // Saving is retried, and reported, on the next change.
  }
  return workspace
}

function downloadWorkspace(workspace: WorkspaceFile) {
  const blob = new Blob([serializeWorkspace(workspace)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'common-ground.workspace.json'
  link.click()
  URL.revokeObjectURL(url)
}

function downloadTextFile(contents: string, fileName: string, type: string) {
  const blob = new Blob([contents], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

function formatDate(date: Date | null, fallback = '—') {
  if (!date) return fallback
  return new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

function formatWorkspaceDate(value: string | undefined, fallback = '—') {
  return value ? formatDate(new Date(`${value}T12:00:00.000Z`), fallback) : fallback
}

function localDateValue(date = new Date()) {
  return new Date(date.valueOf() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

function linkedInUrl(profileUrl: string) {
  return /^linkedin\.com\/in\/[a-z0-9_%.-]+$/i.test(profileUrl) ? `https://www.${profileUrl}` : ''
}

function hasStoredWorkspace() {
  try {
    return typeof localStorage !== 'undefined' && Boolean(localStorage.getItem(WORKSPACE_STORAGE_KEY))
  } catch {
    return false
  }
}

function countOf(count: number, one: string, many = `${one}s`) {
  return `${count.toLocaleString()} ${count === 1 ? one : many}`
}

function scrollBehavior(): ScrollBehavior {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
}

function WaitlistAction({ source }: { source: WaitlistSource }) {
  const onOpen = () =>
    trackValidationEvent(source === 'landing' ? 'waitlist_opened_landing' : 'waitlist_opened_workspace')

  return (
    <div className="waitlist-action">
      <a
        className="waitlist-link"
        href={waitlistUrl(source)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onOpen}
      >
        Join the waitlist <ArrowUpRight size={16} />
      </a>
    </div>
  )
}

function ImportScreen({ onImport, onDemo }: { onImport: (file: File) => Promise<void>; onDemo: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const uploadButtonRef = useRef<HTMLButtonElement>(null)
  const entryDialogRef = useRef<HTMLDialogElement>(null)
  const [view, setView] = useState<'welcome' | 'choices' | 'upload'>(() =>
    hasStoredWorkspace() ? 'upload' : 'welcome',
  )
  const modalOpen = view !== 'welcome'
  const [dragging, setDragging] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!modalOpen) return
    const dialog = entryDialogRef.current
    if (!dialog) return
    dialog.showModal()
    const unlockScroll = lockDocumentScroll()
    return () => {
      if (dialog.open) dialog.close()
      unlockScroll()
    }
  }, [modalOpen])

  useEffect(() => {
    if (view === 'upload') uploadButtonRef.current?.focus()
  }, [view])

  const openDemo = () => {
    trackValidationEvent('demo_selected')
    onDemo()
  }

  const openChoices = (placement: 'hero' | 'bottom') => {
    trackValidationEvent(placement === 'hero' ? 'get_started_hero' : 'get_started_bottom')
    setView('choices')
  }

  const load = async (file?: File) => {
    if (!file) return
    setLoading(true)
    setError('')
    try {
      await onImport(file)
      trackValidationEvent('real_export_loaded')
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : 'The archive could not be opened.'
      setError(`${reason} Choose the complete ZIP from LinkedIn, without unpacking or editing it.`)
      setLoading(false)
    }
  }

  return (
    <main className="import-page">
      <nav className="landing-nav">
        <div className="landing-nav-frame">
          <Brand />
          <span className="privacy-pill">
            <LockKeyhole size={14} /> Your archive stays here
          </span>
        </div>
      </nav>

      <section className="hero">
        <div className="hero-copy">
          <h1>You may already know someone who can help.</h1>
          <p>
            LinkedIn helps you find a person. Common Ground connects your exported connections and message history so
            you can see who is relevant, whether you have actually spoken, and the context before reaching out—all
            inside your browser.
          </p>
        </div>

        <section className="start-panel" aria-labelledby="start-heading">
          <p className="overline">Private relationship workspace</p>
          <h2 id="start-heading">Put your existing network to work.</h2>
          <ul className="outcome-list">
            <li>Find the right person</li>
            <li>Understand the relationship</li>
            <li>Decide who to contact</li>
          </ul>
          <button type="button" className="primary-button" onClick={() => openChoices('hero')}>
            Get Started <ArrowUpRight size={17} />
          </button>
        </section>
      </section>

      <dialog
        ref={entryDialogRef}
        className={`entry-dialog ${view === 'choices' ? 'entry-dialog-choices' : 'entry-dialog-upload'}`}
        aria-labelledby={view === 'choices' ? 'choices-heading' : view === 'upload' ? 'upload-heading' : undefined}
        onClose={(event) => {
          // A close event queued before the dialog was reopened must not dismiss it.
          if (!event.currentTarget.open) setView('welcome')
        }}
      >
        <button
          type="button"
          className="entry-dialog-close"
          aria-label="Close dialog"
          onClick={() => entryDialogRef.current?.close()}
        >
          <X size={18} />
        </button>

        {view === 'choices' && (
          <section className="start-panel choice-panel" aria-labelledby="choices-heading">
            <p className="overline">Choose your path</p>
            <h2 id="choices-heading">Start where you are.</h2>
            <div className="start-options">
              <button type="button" className="start-option" onClick={openDemo}>
                <Sparkles size={20} />
                <span>
                  <strong>Try demo data</strong>
                  <small>Explore a fictional network now.</small>
                </span>
                <ArrowUpRight size={16} />
              </button>
              <button
                type="button"
                className="start-option"
                onClick={() => {
                  trackValidationEvent('free_selected')
                  setView('upload')
                }}
              >
                <UploadCloud size={20} />
                <span>
                  <strong>Use in browser for free</strong>
                  <small>Open your own ZIP. Your data stays on this device.</small>
                </span>
                <ArrowUpRight size={16} />
              </button>
              <div className="start-option paid-option">
                <ShieldCheck size={20} />
                <div>
                  <strong>See what changed in your network</strong>
                  <small>Planned: job changes since your last export, follow-up reminders, and encrypted backup.</small>
                  <span className="planned-price">Planned at $39/year</span>
                  <WaitlistAction source="landing" />
                </div>
              </div>
            </div>
          </section>
        )}

        {view === 'upload' && (
          <section
            className={`drop-card ${dragging ? 'is-dragging' : ''}`}
            aria-label="LinkedIn archive upload"
            onDragEnter={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={(event) => {
              event.preventDefault()
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
            }}
            onDrop={(event) => {
              event.preventDefault()
              setDragging(false)
              void load(event.dataTransfer.files[0])
            }}
          >
            <div className="upload-icon">
              <UploadCloud size={28} />
            </div>
            <h2 id="upload-heading">{loading ? 'Reading your archive…' : 'Open your LinkedIn export'}</h2>
            <p>Choose the complete ZIP you downloaded from LinkedIn.</p>
            <button
              ref={uploadButtonRef}
              type="button"
              className="primary-button"
              onClick={() => inputRef.current?.click()}
              disabled={loading}
            >
              {loading ? <LoaderCircle className="spin" size={18} /> : <Download size={18} />}
              {loading ? 'Preparing workspace' : 'Choose ZIP archive'}
            </button>
            <input
              ref={inputRef}
              type="file"
              accept=".zip,application/zip"
              hidden
              onChange={(event) => {
                void load(event.target.files?.[0])
                // Lets the same file be chosen again after it is replaced on disk.
                event.target.value = ''
              }}
            />
            <span className="drop-hint">or drop it here · your archive stays in this browser</span>
            <div className="import-choice">
              <span>or</span>
            </div>
            <button type="button" className="demo-button" onClick={openDemo} disabled={loading}>
              <Sparkles size={17} /> Explore demo workspace
            </button>
            <span className="sr-only" role="status">
              {loading ? 'Reading your archive…' : ''}
            </span>
            {error && (
              <div className="import-error" role="alert">
                <CircleAlert size={16} /> {error}
              </div>
            )}
          </section>
        )}
      </dialog>

      <section className="use-cases" aria-labelledby="use-cases-heading">
        <header>
          <h2 id="use-cases-heading">Ask questions that cross your network and message history.</h2>
        </header>
        <div className="use-case-grid">
          <article>
            <span className="use-case-icon">
              <BriefcaseBusiness size={21} />
            </span>
            <div>
              <h3>Which founders have I actually spoken with?</h3>
              <p>Combine role information with two-way conversation history.</p>
            </div>
          </article>
          <article>
            <span className="use-case-icon">
              <ArrowUpRight size={21} />
            </span>
            <div>
              <h3>Who did I contact without receiving a reply?</h3>
              <p>See outbound-only relationships across the complete network.</p>
            </div>
          </article>
          <article>
            <span className="use-case-icon">
              <Inbox size={21} />
            </span>
            <div>
              <h3>Which connections have no matching conversation?</h3>
              <p>Separate accumulated connections from relationships with visible history.</p>
            </div>
          </article>
        </div>
        <div
          className="data-join"
          role="img"
          aria-label="Common Ground combines connection role and company data with message direction, recency, and history"
        >
          <div className="data-source">
            <code>Connections.csv</code>
            <span>Role · Company</span>
          </div>
          <span className="join-operator" aria-hidden="true">
            +
          </span>
          <div className="data-source">
            <code>Messages.csv</code>
            <span>Direction · Recency · History</span>
          </div>
          <span className="join-operator join-arrow" aria-hidden="true">
            →
          </span>
          <div className="data-source data-result">
            <strong>Common Ground</strong>
            <span>Relationship context</span>
          </div>
        </div>
      </section>

      <section className="tool-boundary" aria-labelledby="tool-boundary-heading">
        <header>
          <h2 id="tool-boundary-heading">Use the right tool for the question.</h2>
          <p>Common Ground is a companion to LinkedIn, not a replacement.</p>
        </header>
        <div className="tool-boundary-grid">
          <article>
            <h3>Use LinkedIn for</h3>
            <ul>
              <li>Current profiles and locations</li>
              <li>Finding one particular person</li>
              <li>Sending and continuing messages</li>
            </ul>
          </article>
          <article>
            <h3>Use Common Ground for</h3>
            <ul>
              <li>Combining role or company with relationship status</li>
              <li>Reviewing conversation evidence across many connections</li>
              <li>Keeping private notes, tags, and portable annotations</li>
              <li>Working locally with a snapshot you control</li>
            </ul>
          </article>
        </div>
      </section>

      <section className="export-guide" aria-labelledby="export-guide-heading">
        <header>
          <h2 id="export-guide-heading">Get your LinkedIn archive.</h2>
          <p>Use LinkedIn on desktop to request the larger account-data archive that Common Ground can open.</p>
        </header>
        <div className="export-steps">
          <article>
            <div className="export-step-copy">
              <span>1</span>
              <div>
                <h3>Open Download your data</h3>
                <p>
                  Go to Settings &amp; Privacy → Data privacy, then choose <strong>Download your data</strong>.
                </p>
              </div>
            </div>
            <figure>
              <a
                href={linkedInDataPrivacyScreenshot}
                target="_blank"
                rel="noreferrer"
                aria-label="Open the LinkedIn Data privacy settings screenshot"
              >
                <img
                  src={linkedInDataPrivacyScreenshot}
                  width="1194"
                  height="771"
                  loading="lazy"
                  decoding="async"
                  alt="LinkedIn Data privacy settings with Download your data highlighted"
                />
              </a>
            </figure>
          </article>
          <article>
            <div className="export-step-copy">
              <span>2</span>
              <div>
                <h3>Request the larger archive</h3>
                <p>
                  Select the larger data archive and click <strong>Request archive</strong>. LinkedIn will email you
                  when it is ready.
                </p>
              </div>
            </div>
            <figure>
              <a
                href={linkedInRequestArchiveScreenshot}
                target="_blank"
                rel="noreferrer"
                aria-label="Open the LinkedIn archive request screenshot"
              >
                <img
                  src={linkedInRequestArchiveScreenshot}
                  width="1194"
                  height="701"
                  loading="lazy"
                  decoding="async"
                  alt="LinkedIn Download my data page with the larger archive selected and a 24-hour estimate"
                />
              </a>
            </figure>
          </article>
        </div>
        <div className="export-notes">
          <article>
            <Clock3 size={21} />
            <div>
              <strong>Allow up to 24 hours.</strong>
              <p>
                LinkedIn may prepare a request in stages, so do not expect the complete archive immediately. If you
                receive multiple notifications, wait for the larger archive. Its download link is currently available
                for 72 hours.
              </p>
            </div>
          </article>
          <article>
            <ShieldCheck size={21} />
            <div>
              <strong>Keep a private backup.</strong>
              <p>
                Export periodically so you retain a snapshot you control if you ever lose access to your account. The
                ZIP contains sensitive personal data, so store it securely.
              </p>
            </div>
          </article>
        </div>
        <a className="export-help-link" href={LINKEDIN_DOWNLOAD_HELP_URL} target="_blank" rel="noreferrer">
          Read LinkedIn’s current download instructions <ArrowUpRight size={15} />
        </a>
      </section>

      <section className="showcase-section">
        <header>
          <h2>Tested on a real network, not only demo data.</h2>
          <p>
            These screenshots come from the creator’s own 1,660-connection export. Privacy mode keeps every identity,
            company, raw title, annotation, and message hidden.
          </p>
        </header>
        <figure className="showcase-primary">
          <a
            href={networkOverviewScreenshot}
            target="_blank"
            rel="noreferrer"
            aria-label="Open the real network overview screenshot"
          >
            <img
              src={networkOverviewScreenshot}
              width="1440"
              height="1024"
              loading="lazy"
              decoding="async"
              alt="Privacy-masked Common Ground workspace showing statistics from a real 1,660-connection network"
            />
          </a>
          <figcaption>
            <strong>Audit the whole network</strong>
            <span>
              1,660 identifiable connections, 8,774 archived messages, and relationship status in one workspace.
            </span>
          </figcaption>
        </figure>
        <div className="showcase-grid">
          <figure>
            <a
              href={foundersTwoWayScreenshot}
              target="_blank"
              rel="noreferrer"
              aria-label="Open the filtered founders screenshot"
            >
              <img
                src={foundersTwoWayScreenshot}
                width="1440"
                height="1024"
                loading="lazy"
                decoding="async"
                alt="Privacy-masked real network filtered to founders with two-way conversations"
              />
            </a>
            <figcaption>
              <strong>Turn a question into a shortlist</strong>
              <span>The real archive contains 140 founders with matched two-way conversation history.</span>
            </figcaption>
          </figure>
          <figure>
            <a
              href={relationshipDetailScreenshot}
              target="_blank"
              rel="noreferrer"
              aria-label="Open the private relationship detail screenshot"
            >
              <img
                src={relationshipDetailScreenshot}
                width="1440"
                height="1024"
                loading="lazy"
                decoding="async"
                alt="Privacy-masked relationship details showing message counts, direction, threads, and recency"
              />
            </a>
            <figcaption>
              <strong>Inspect the evidence safely</strong>
              <span>Relationship metrics remain useful while message content and personal context stay hidden.</span>
            </figcaption>
          </figure>
        </div>
      </section>
      <section className="closing-cta" aria-label="Get started with Common Ground">
        <button type="button" className="primary-button" onClick={() => openChoices('bottom')}>
          Get Started <ArrowUpRight size={17} />
        </button>
      </section>
      <CreatorFooter />
    </main>
  )
}

function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <span />
        <span />
      </span>
      <span>Common Ground</span>
    </div>
  )
}

function CreatorFooter() {
  return (
    <footer className="creator-footer">
      <div>
        <span className="creator-kicker">Made thoughtfully in Dubai</span>
        <strong>
          Built by{' '}
          <a href={CREATOR_SITE_URL} target="_blank" rel="noreferrer">
            Alexander Kadyrov
          </a>
        </strong>
        <small>Small, focused tools for messy real-world workflows.</small>
        <small>
          Also by Alexander:{' '}
          <a href={SAY42_URL} target="_blank" rel="noreferrer">
            Say42
          </a>
          , post on social media every day, even when your week gets busy.
        </small>
        <small>Cookie-free analytics counts visits and button choices. It never receives archive content.</small>
      </div>
      <nav aria-label="Creator links">
        <a href={CREATOR_GITHUB_URL} target="_blank" rel="noreferrer">
          <Code2 size={16} /> GitHub
        </a>
        <a className="creator-cta" href={CREATOR_LINKEDIN_URL} target="_blank" rel="noreferrer">
          <MessageCircle size={16} /> Discuss a project
        </a>
      </nav>
    </footer>
  )
}

export function Dashboard({ data, isDemo, onReset }: { data: ArchiveData; isDemo: boolean; onReset: () => void }) {
  const [privacyMode, setPrivacyMode] = useState(isDemo ? false : DEFAULT_PRIVACY_MODE)
  const [query, setQuery] = useState('')
  const [selectedRoles, setSelectedRoles] = useState<Set<RoleFilterCategory>>(new Set())
  const [conversation, setConversation] = useState<ConversationFilter>('all')
  const [outreachStatus, setOutreachStatus] = useState<OutreachStatusFilter>('all')
  const [outreachActivity, setOutreachActivity] = useState<OutreachActivityFilter>('all')
  const [recency, setRecency] = useState<RecencyFilter>('all')
  const [messageDepth, setMessageDepth] = useState<MessageDepthFilter>('all')
  const [threadCount, setThreadCount] = useState<ThreadCountFilter>('all')
  const [lastDirection, setLastDirection] = useState<LastDirectionFilter>('all')
  const [locationFilter, setLocationFilter] = useState<LocationFilter>('all')
  const [dubaiSignalsOnly, setDubaiSignalsOnly] = useState(false)
  const [sort, setSort] = useState<SortMode>('connected')
  const [batchSize, setBatchSize] = useState<ResultBatchSize>(DEFAULT_RESULT_BATCH_SIZE)
  const [visibleCount, setVisibleCount] = useState<number>(DEFAULT_RESULT_BATCH_SIZE)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [shortlistIds, setShortlistIds] = useState<Set<string>>(new Set())
  const [exportOpen, setExportOpen] = useState(false)
  const [exportNotice, setExportNotice] = useState('')
  const [workspace, setWorkspace] = useState<WorkspaceFile>(() =>
    isDemo ? createDemoWorkspace(data) : loadWorkspace(data),
  )
  const [workspaceNotice, setWorkspaceNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const workspaceInputRef = useRef<HTMLInputElement>(null)
  const workspaceMenuRef = useRef<HTMLDetailsElement>(null)
  const explorerRef = useRef<HTMLElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const filterPanelRef = useRef<HTMLElement>(null)
  const referenceDate = useMemo(() => new Date(), [])
  const overlayOpen = exportOpen || selectedId !== null || filtersOpen

  useEffect(() => {
    if (!overlayOpen) return
    return lockDocumentScroll()
  }, [overlayOpen])

  useEffect(() => {
    // The dashboard replaces the landing page, so it starts at the top with focus on its heading.
    window.scrollTo(0, 0)
    headingRef.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const panel = filterPanelRef.current
    if (!filtersOpen || !panel) return
    const release = holdFocusIn(panel, () => setFiltersOpen(false))
    const desktop = window.matchMedia('(min-width: 821px)')
    const closeOnDesktop = () => desktop.matches && setFiltersOpen(false)
    desktop.addEventListener('change', closeOnDesktop)
    return () => {
      desktop.removeEventListener('change', closeOnDesktop)
      release()
    }
  }, [filtersOpen])

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      const menu = workspaceMenuRef.current
      if (event.key !== 'Escape' || !menu?.open) return
      menu.open = false
      menu.querySelector('summary')?.focus()
    }
    const closeOnOutsidePress = (event: PointerEvent) => {
      const menu = workspaceMenuRef.current
      if (menu?.open && !menu.contains(event.target as Node)) menu.open = false
    }
    document.addEventListener('keydown', closeOnEscape)
    document.addEventListener('pointerdown', closeOnOutsidePress)
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      document.removeEventListener('pointerdown', closeOnOutsidePress)
    }
  }, [])

  const identifiable = useMemo(() => data.connections.filter((person) => person.isIdentifiable), [data])
  const privacyAliases = useMemo(() => createPrivacyAliases(identifiable), [identifiable])
  const searchNeedle = useMemo(() => normalizeSearchQuery(query), [query])
  const messageMatchCounts = useMemo(() => {
    const counts = new Map<string, number>()
    if (privacyMode || !searchNeedle) return counts
    for (const [personId, messages] of data.messagesByPerson) {
      const count = countMessageMatches(messages, searchNeedle)
      if (count > 0) counts.set(personId, count)
    }
    return counts
  }, [data.messagesByPerson, privacyMode, searchNeedle])
  const conversationCounts = useMemo(() => conversationCountsFor(data), [data])
  const quickQuestionCounts = useMemo(
    () =>
      new Map(
        QUICK_QUESTIONS.map((question) => [question.id, countQuickQuestionMatches(data, question, referenceDate)]),
      ),
    [data, referenceDate],
  )
  const recencyCounts = useMemo(
    () =>
      new Map(
        RECENCY_FILTER_OPTIONS.map((option) => [
          option.value,
          identifiable.filter((person) => matchesRecencyFilter(statsFor(data, person.id), option.value, referenceDate))
            .length,
        ]),
      ),
    [data, identifiable, referenceDate],
  )
  const messageDepthCounts = useMemo(
    () =>
      new Map(
        MESSAGE_DEPTH_FILTER_OPTIONS.map((option) => [
          option.value,
          identifiable.filter((person) => matchesMessageDepthFilter(statsFor(data, person.id), option.value)).length,
        ]),
      ),
    [data, identifiable],
  )
  const threadCountCounts = useMemo(
    () =>
      new Map(
        THREAD_COUNT_FILTER_OPTIONS.map((option) => [
          option.value,
          identifiable.filter((person) => matchesThreadCountFilter(statsFor(data, person.id), option.value)).length,
        ]),
      ),
    [data, identifiable],
  )
  const lastDirectionCounts = useMemo(
    () =>
      new Map(
        LAST_DIRECTION_FILTER_OPTIONS.map((option) => [
          option.value,
          identifiable.filter((person) => matchesLastDirectionFilter(statsFor(data, person.id), option.value)).length,
        ]),
      ),
    [data, identifiable],
  )
  const outreachStatusCounts = useMemo(
    () =>
      new Map(
        OUTREACH_STATUS_OPTIONS.map((option) => [
          option.value,
          identifiable.filter(
            (person) => (workspace.people[person.id]?.outreachStatus?.value ?? 'not-started') === option.value,
          ).length,
        ]),
      ),
    [identifiable, workspace],
  )
  const outreachActivityCounts = useMemo(
    () =>
      new Map(
        OUTREACH_ACTIVITY_OPTIONS.map((option) => [
          option.value,
          identifiable.filter((person) =>
            matchesOutreachActivity(workspace.people[person.id]?.lastContactedAt?.value, option.value, referenceDate),
          ).length,
        ]),
      ),
    [identifiable, referenceDate, workspace],
  )
  const cityOptions = useMemo(
    () =>
      [
        ...new Set(
          Object.values(workspace.people)
            .map((annotation) => annotation.location?.value.trim() ?? '')
            .filter(Boolean),
        ),
      ].sort(),
    [workspace],
  )

  const filtered = useMemo(() => {
    const people = identifiable.filter((person) => {
      const stats = statsFor(data, person.id)
      const annotation = workspace.people[person.id]
      const location = annotation?.location?.value.trim() ?? ''
      const personalStatus = annotation?.outreachStatus?.value ?? 'not-started'
      const presentation = personPresentation(person, privacyAliases, privacyMode)
      const searchValues = privacyMode
        ? [presentation.name, presentation.company, presentation.position, person.roles.join(' ')]
        : [
            person.fullName,
            person.company,
            person.position,
            location,
            annotation?.tags?.value.join(' ') ?? '',
            annotation?.notes?.value ?? '',
          ]
      const matchesQuery =
        !searchNeedle ||
        searchValues.some((value) => textMatchesSearch(value, searchNeedle)) ||
        (messageMatchCounts.get(person.id) ?? 0) > 0
      const matchesRole = matchesRoleFilters(person.roles, selectedRoles)
      const matchesConversation =
        conversation === 'all' || (conversation === 'any' ? stats.status !== 'none' : stats.status === conversation)
      const matchesOutreachStatus = outreachStatus === 'all' || personalStatus === outreachStatus
      const matchesActivity = matchesOutreachActivity(
        annotation?.lastContactedAt?.value,
        outreachActivity,
        referenceDate,
      )
      const matchesRelationship = matchesRelationshipFilters(
        stats,
        recency,
        messageDepth,
        threadCount,
        lastDirection,
        referenceDate,
      )
      const matchesLocation =
        privacyMode ||
        locationFilter === 'all' ||
        (locationFilter === 'unknown' ? !location : location.toLocaleLowerCase() === locationFilter.toLocaleLowerCase())
      return (
        matchesQuery &&
        matchesRole &&
        matchesConversation &&
        matchesOutreachStatus &&
        matchesActivity &&
        matchesRelationship &&
        matchesLocation &&
        (privacyMode || !dubaiSignalsOnly || person.dubaiCompanySignal)
      )
    })

    return people.sort((a, b) => {
      if (sort === 'name') {
        return personPresentation(a, privacyAliases, privacyMode).name.localeCompare(
          personPresentation(b, privacyAliases, privacyMode).name,
        )
      }
      if (sort === 'messages') return statsFor(data, b.id).messageCount - statsFor(data, a.id).messageCount
      if (sort === 'activity') {
        return (
          (Date.parse(workspace.people[b.id]?.lastContactedAt?.value ?? '') || 0) -
            (Date.parse(workspace.people[a.id]?.lastContactedAt?.value ?? '') || 0) ||
          (workspace.people[b.id]?.outreachStatus ? 1 : 0) - (workspace.people[a.id]?.outreachStatus ? 1 : 0)
        )
      }
      if (sort === 'contacted') {
        return (
          (statsFor(data, b.id).lastMessageAt?.valueOf() ?? 0) - (statsFor(data, a.id).lastMessageAt?.valueOf() ?? 0)
        )
      }
      return (b.connectedOn?.valueOf() ?? 0) - (a.connectedOn?.valueOf() ?? 0)
    })
  }, [
    conversation,
    outreachActivity,
    outreachStatus,
    data,
    dubaiSignalsOnly,
    identifiable,
    locationFilter,
    lastDirection,
    messageMatchCounts,
    messageDepth,
    privacyAliases,
    privacyMode,
    recency,
    referenceDate,
    searchNeedle,
    selectedRoles,
    sort,
    threadCount,
    workspace,
  ])

  const shortlistedPeople = useMemo(
    () => identifiable.filter((person) => shortlistIds.has(person.id)),
    [identifiable, shortlistIds],
  )
  const exportColumns = useMemo(() => shortlistColumns(privacyMode), [privacyMode])
  const exportRows = useMemo(
    () =>
      buildShortlistRows({
        people: shortlistedPeople,
        data,
        workspace,
        privacyAliases,
        privacyMode,
      }),
    [data, privacyAliases, privacyMode, shortlistedPeople, workspace],
  )
  const allFilteredSelected = filtered.length > 0 && filtered.every((person) => shortlistIds.has(person.id))
  const workspaceArtifactCount = countAnnotations(workspace) + workspace.savedShortlists.length

  // biome-ignore lint/correctness/useExhaustiveDependencies: Reset result batching when any result-shaping control changes.
  useEffect(
    () => setVisibleCount(batchSize),
    [
      batchSize,
      query,
      selectedRoles,
      conversation,
      outreachStatus,
      outreachActivity,
      recency,
      messageDepth,
      threadCount,
      lastDirection,
      locationFilter,
      dubaiSignalsOnly,
      sort,
    ],
  )

  const selected = selectedId ? (data.connections.find((person) => person.id === selectedId) ?? null) : null
  const founderCount = identifiable.filter((person) => person.roles.includes('Founder')).length
  const messagedCount = identifiable.filter((person) => statsFor(data, person.id).status !== 'none').length
  const twoWayCount = identifiable.filter((person) => statsFor(data, person.id).status === 'two-way').length
  const activeFilterCount =
    selectedRoles.size +
    (conversation === 'all' ? 0 : 1) +
    (outreachStatus === 'all' ? 0 : 1) +
    (outreachActivity === 'all' ? 0 : 1) +
    (recency === 'all' ? 0 : 1) +
    (messageDepth === 'all' ? 0 : 1) +
    (threadCount === 'all' ? 0 : 1) +
    (lastDirection === 'all' ? 0 : 1) +
    (!privacyMode && locationFilter !== 'all' ? 1 : 0) +
    (!privacyMode && dubaiSignalsOnly ? 1 : 0)
  const activeQuickQuestion = QUICK_QUESTIONS.find(
    (question) =>
      !query &&
      locationFilter === 'all' &&
      !dubaiSignalsOnly &&
      outreachStatus === 'all' &&
      outreachActivity === 'all' &&
      conversation === question.conversation &&
      recency === question.recency &&
      messageDepth === question.messageDepth &&
      threadCount === question.threadCount &&
      lastDirection === question.lastDirection &&
      selectedRoles.size === question.roles.length &&
      question.roles.every((role) => selectedRoles.has(role)),
  )

  const togglePrivacyMode = () => {
    if (privacyMode) {
      if (
        !window.confirm('Turn off Privacy mode and show real names, companies, raw titles, messages, and annotations?')
      )
        return
      setPrivacyMode(false)
      return
    }
    setPrivacyMode(true)
    setQuery('')
    setLocationFilter('all')
    setDubaiSignalsOnly(false)
    setSort('connected')
  }

  const persistWorkspace = (next: WorkspaceFile) => {
    setWorkspace(next)
    if (isDemo) return true
    try {
      localStorage.setItem(WORKSPACE_STORAGE_KEY, serializeWorkspace(next))
      return true
    } catch {
      setWorkspaceNotice({
        tone: 'error',
        message: 'Changes not saved in this browser. Export the workspace to keep a copy.',
      })
      return false
    }
  }

  const closeWorkspaceMenu = () => {
    const menu = workspaceMenuRef.current
    if (!menu) return
    menu.open = false
    menu.querySelector('summary')?.focus()
  }

  const updateAnnotation = (id: string, draft: AnnotationDraft) => {
    const next = updatePersonAnnotation(workspace, id, draft)
    if (!persistWorkspace(next)) return false
    setWorkspaceNotice({
      tone: 'success',
      message: isDemo ? 'Annotation saved for this demo session.' : 'Annotation saved locally.',
    })
    return true
  }

  const importWorkspace = async (file?: File) => {
    if (!file) return
    try {
      const imported = parseWorkspaceFile(await file.text())
      const next = mergeWorkspaces(workspace, imported, data)
      if (!persistWorkspace(next)) return
      setWorkspaceNotice({
        tone: 'success',
        message: `Workspace imported with ${countOf(countAnnotations(imported), 'annotated person', 'annotated people')} and ${countOf(imported.savedShortlists.length, 'saved shortlist')}.`,
      })
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : 'The workspace could not be imported.'
      setWorkspaceNotice({
        tone: 'error',
        message: `${reason} Choose a .json file exported from Common Ground.`,
      })
    } finally {
      if (workspaceInputRef.current) workspaceInputRef.current.value = ''
    }
  }

  const clearWorkspace = () => {
    const warning = isDemo
      ? 'Clear all annotations and saved shortlists from this demo session?'
      : 'Clear all annotations and saved shortlists from this browser? Export the workspace first if you need a backup.'
    if (!window.confirm(warning)) return
    const next = createWorkspace(data)
    closeWorkspaceMenu()
    setShortlistIds(new Set())
    if (!persistWorkspace(next)) return
    setWorkspaceNotice({
      tone: 'success',
      message: isDemo ? 'Demo workspace cleared for this session.' : 'Local workspace cleared.',
    })
  }

  const clearFilters = () => {
    setQuery('')
    setSelectedRoles(new Set())
    setConversation('all')
    setOutreachStatus('all')
    setOutreachActivity('all')
    setRecency('all')
    setMessageDepth('all')
    setThreadCount('all')
    setLastDirection('all')
    setLocationFilter('all')
    setDubaiSignalsOnly(false)
  }

  const showExplorer = () => {
    window.requestAnimationFrame(() =>
      explorerRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' }),
    )
  }

  const applyQuickQuestion = (question: QuickQuestion) => {
    if (activeQuickQuestion?.id === question.id) {
      clearFilters()
      showExplorer()
      return
    }

    setQuery('')
    setSelectedRoles(new Set(question.roles))
    setConversation(question.conversation)
    setOutreachStatus('all')
    setOutreachActivity('all')
    setRecency(question.recency)
    setMessageDepth(question.messageDepth)
    setThreadCount(question.threadCount)
    setLastDirection(question.lastDirection)
    setLocationFilter('all')
    setDubaiSignalsOnly(false)
    setSort(question.sort)
    setFiltersOpen(false)
    showExplorer()
  }

  const setPersonShortlisted = (personId: string, selected: boolean) => {
    setShortlistIds((current) => {
      const next = new Set(current)
      if (selected) next.add(personId)
      else next.delete(personId)
      return next
    })
  }

  const toggleFilteredShortlist = () => {
    setShortlistIds((current) => {
      const next = new Set(current)
      for (const person of filtered) {
        if (allFilteredSelected) next.delete(person.id)
        else next.add(person.id)
      }
      return next
    })
  }

  const openExport = () => {
    setExportNotice('')
    setExportOpen(true)
  }

  const saveCurrentShortlist = () => {
    const defaultName = `Shortlist ${new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date())}`
    const name = window.prompt('Name this shortlist', defaultName)
    if (name === null) return
    if (!name.trim()) {
      setWorkspaceNotice({ tone: 'error', message: 'Shortlist not saved. Select Save again and enter a name.' })
      return
    }
    try {
      const next = createSavedShortlist(workspace, name, shortlistIds)
      if (!persistWorkspace(next)) return
      setWorkspaceNotice({
        tone: 'success',
        message: `Saved “${next.savedShortlists.at(-1)?.name}” with ${countOf(shortlistIds.size, 'person', 'people')}.`,
      })
    } catch (cause) {
      setWorkspaceNotice({
        tone: 'error',
        message: cause instanceof Error ? cause.message : 'The shortlist could not be saved.',
      })
    }
  }

  const openSavedShortlist = (shortlist: SavedShortlist) => {
    const availableIds = new Set(identifiable.map((person) => person.id))
    const selectedIds = shortlist.personIds.filter((id) => availableIds.has(id))
    const missingCount = shortlist.personIds.length - selectedIds.length
    setShortlistIds(new Set(selectedIds))
    closeWorkspaceMenu()
    setWorkspaceNotice({
      tone: 'success',
      message: missingCount
        ? `Opened “${shortlist.name}”: ${selectedIds.length.toLocaleString()} available, ${missingCount.toLocaleString()} not present in this archive.`
        : `Opened “${shortlist.name}” with ${countOf(selectedIds.length, 'person', 'people')}.`,
    })
  }

  const renameShortlist = (shortlist: SavedShortlist) => {
    const name = window.prompt('Rename this shortlist', shortlist.name)
    if (name === null || name.trim() === shortlist.name) return
    if (!name.trim()) {
      setWorkspaceNotice({ tone: 'error', message: 'Shortlist not renamed. Select rename again and enter a name.' })
      return
    }
    try {
      const next = renameSavedShortlist(workspace, shortlist.id, name)
      if (!persistWorkspace(next)) return
      setWorkspaceNotice({ tone: 'success', message: `Renamed shortlist to “${name.trim()}”.` })
    } catch (cause) {
      setWorkspaceNotice({
        tone: 'error',
        message: cause instanceof Error ? cause.message : 'The shortlist could not be renamed.',
      })
    }
  }

  const removeSavedShortlist = (shortlist: SavedShortlist) => {
    if (
      !window.confirm(`Delete the saved shortlist “${shortlist.name}”? This will not delete any people or annotations.`)
    )
      return
    if (!persistWorkspace(deleteSavedShortlist(workspace, shortlist.id))) return
    setWorkspaceNotice({ tone: 'success', message: `Deleted “${shortlist.name}”.` })
  }

  const downloadShortlist = (format: 'csv' | 'markdown') => {
    if (format === 'csv') {
      downloadTextFile(
        shortlistToCsv(exportRows, exportColumns),
        'common-ground-shortlist.csv',
        'text/csv;charset=utf-8',
      )
    } else {
      downloadTextFile(
        shortlistToMarkdown(exportRows, exportColumns),
        'common-ground-shortlist.md',
        'text/markdown;charset=utf-8',
      )
    }
    setExportNotice(
      `${countOf(exportRows.length, 'person', 'people')} exported as ${format === 'csv' ? 'CSV' : 'Markdown'}.`,
    )
  }

  const copyShortlist = async () => {
    try {
      await navigator.clipboard.writeText(shortlistToCopyText(exportRows, privacyMode))
      setExportNotice(`${countOf(exportRows.length, 'person', 'people')} copied to the clipboard.`)
    } catch {
      setExportNotice('Clipboard access was unavailable. Download CSV or Markdown instead.')
    }
  }

  return (
    <div className={`app-shell ${shortlistIds.size ? 'has-shortlist' : ''}`}>
      <header className={`app-header ${privacyMode ? 'privacy-active' : ''}`}>
        <div className="app-header-frame">
          <div className="header-identity">
            <Brand />
            <span className="local-status">
              <span /> Local session
            </span>
            {isDemo && (
              <span className="demo-status">
                <Sparkles size={13} /> Demo data
              </span>
            )}
          </div>
          <div className="header-actions">
            <button
              type="button"
              className={`privacy-toggle ${privacyMode ? 'active' : ''}`}
              onClick={togglePrivacyMode}
              aria-pressed={privacyMode}
            >
              {privacyMode ? <EyeOff size={16} /> : <Eye size={16} />}
              {privacyMode ? 'Privacy on' : 'Privacy mode'}
            </button>
            <details className="workspace-menu" ref={workspaceMenuRef}>
              <summary
                aria-label={
                  workspaceArtifactCount > 0
                    ? `Workspace, ${countOf(workspaceArtifactCount, 'saved item')}`
                    : 'Workspace'
                }
              >
                <StickyNote size={16} /> <span className="workspace-label">Workspace</span>
                {workspaceArtifactCount > 0 && <span className="workspace-count">{workspaceArtifactCount}</span>}
                <ChevronDown size={13} />
              </summary>
              <div className="workspace-menu-panel">
                {workspace.savedShortlists.length > 0 && (
                  <section className="saved-shortlists" aria-labelledby="saved-shortlists-heading">
                    <header>
                      <strong id="saved-shortlists-heading">Saved shortlists</strong>
                      <small>Open a list as the current selection</small>
                    </header>
                    <ul>
                      {workspace.savedShortlists.map((shortlist) => (
                        <li key={shortlist.id}>
                          <button
                            type="button"
                            className="saved-shortlist-open"
                            onClick={() => openSavedShortlist(shortlist)}
                          >
                            <ListTree size={15} />
                            <span>
                              <strong>{shortlist.name}</strong>
                              <small>{countOf(shortlist.personIds.length, 'person', 'people')}</small>
                            </span>
                          </button>
                          <div className="saved-shortlist-actions">
                            <button
                              type="button"
                              onClick={() => renameShortlist(shortlist)}
                              aria-label={`Rename ${shortlist.name}`}
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeSavedShortlist(shortlist)}
                              aria-label={`Delete ${shortlist.name}`}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                <button
                  type="button"
                  onClick={() => {
                    downloadWorkspace(workspace)
                    closeWorkspaceMenu()
                  }}
                >
                  <FileDown size={16} />
                  <span>
                    <strong>Export workspace</strong>
                    <small>Download annotations and saved lists as JSON</small>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    workspaceInputRef.current?.click()
                    closeWorkspaceMenu()
                  }}
                >
                  <FileUp size={16} />
                  <span>
                    <strong>Import workspace</strong>
                    <small>Restore or merge a backup</small>
                  </span>
                </button>
                <button type="button" className="danger" onClick={clearWorkspace}>
                  <Trash2 size={16} />
                  <span>
                    <strong>Clear workspace</strong>
                    <small>Remove local annotations and saved lists</small>
                  </span>
                </button>
              </div>
            </details>
            <input
              ref={workspaceInputRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(event) => void importWorkspace(event.target.files?.[0])}
            />
            <button type="button" className="quiet-button close-archive" onClick={onReset}>
              <ArrowLeft size={16} /> {isDemo ? 'Close demo' : 'Close archive'}
            </button>
          </div>
        </div>
      </header>

      <div role="status">
        {workspaceNotice && (
          <div className={`workspace-notice ${workspaceNotice.tone}`}>
            {workspaceNotice.tone === 'success' ? <Check size={16} /> : <CircleAlert size={16} />}
            <span>{workspaceNotice.message}</span>
            <button type="button" onClick={() => setWorkspaceNotice(null)} aria-label="Dismiss notice">
              <X size={14} />
            </button>
          </div>
        )}
      </div>

      {privacyMode && (
        <div className="privacy-watermark">
          <ShieldCheck size={15} /> Privacy mode · identifying details masked
        </div>
      )}
      {isDemo && (
        <div className="demo-watermark">
          <Sparkles size={14} /> Fictional demo data
        </div>
      )}

      <main className="dashboard">
        <section className="dashboard-heading">
          <div>
            <p className="overline">Relationship workspace</p>
            <h1 ref={headingRef} tabIndex={-1}>
              Your network at a glance
            </h1>
            <p>
              {isDemo
                ? `${countOf(identifiable.length, 'fictional connection')} created to explore every feature safely.`
                : `${countOf(identifiable.length, 'identifiable connection')}, current through this export.`}
            </p>
          </div>
          <div className={`archive-chip ${isDemo ? 'is-demo' : ''}`}>
            {isDemo ? <Sparkles size={17} /> : <ContactRound size={17} />}
            {isDemo
              ? 'Curated demo workspace'
              : `${data.archiveFilesUsed.length} relevant files used · ${data.archiveFileCount} present`}
          </div>
        </section>

        <section className="stats-grid">
          <StatCard
            icon={<Users />}
            value={identifiable.length}
            label="Connections"
            detail={`${countOf(data.unavailableConnectionCount, 'unavailable profile')} omitted`}
          />
          <StatCard
            icon={<BriefcaseBusiness />}
            value={founderCount}
            label="Founders"
            detail="Multi-label title matching"
            tone="gold"
          />
          <StatCard
            icon={<MessageCircle />}
            value={messagedCount}
            label="With messages"
            detail={`${countOf(data.messageCount, 'message')} in archive`}
            tone="blue"
          />
          <StatCard icon={<Inbox />} value={twoWayCount} label="Two-way" detail="Both sent and received" tone="green" />
        </section>

        {!isDemo && (
          <aside className="workspace-waitlist" aria-label="Planned Common Ground features">
            <div>
              <p className="overline">What comes next</p>
              <strong>See who changed jobs since your last export.</strong>
              <span>Snapshot comparisons, follow-up reminders, and encrypted backup are planned at $39/year.</span>
            </div>
            <WaitlistAction source="workspace" />
          </aside>
        )}

        <section className="quick-questions" aria-labelledby="quick-questions-heading">
          <header>
            <div>
              <h2 id="quick-questions-heading">Start with a useful question</h2>
              <p>Each shortcut applies ordinary filters you can inspect, change, or clear.</p>
            </div>
          </header>
          <div className="quick-question-grid">
            {QUICK_QUESTIONS.map((question) => {
              const active = activeQuickQuestion?.id === question.id
              return (
                <button
                  type="button"
                  key={question.id}
                  className={active ? 'active' : ''}
                  aria-pressed={active}
                  onClick={() => applyQuickQuestion(question)}
                >
                  <span className="quick-question-copy">
                    <strong>{question.title}</strong>
                    <small>{question.filterSummary}</small>
                  </span>
                  <span className="quick-question-result">
                    <strong>{quickQuestionCounts.get(question.id)?.toLocaleString() ?? '0'}</strong>
                    <small>people</small>
                  </span>
                  <ArrowUpRight size={17} aria-hidden="true" />
                </button>
              )
            })}
          </div>
        </section>

        <section className="location-notice">
          <div className="notice-icon">{privacyMode ? <ShieldCheck size={20} /> : <MapPin size={20} />}</div>
          <div>
            <strong>
              {privacyMode
                ? 'Identifying details are masked; role categories stay useful.'
                : isDemo
                  ? 'Demo locations are manual annotations.'
                  : 'LinkedIn did not include connection locations.'}
            </strong>
            <span>
              {privacyMode
                ? 'Names, companies, raw job titles, private locations, tags, notes, and messages stay hidden. Progress, last-touch dates, and broad roles such as Founder or Engineering remain visible for working and filtering. Source files and workspace data are unchanged.'
                : isDemo
                  ? 'They illustrate context you can add yourself; LinkedIn does not supply locations for connections in this export.'
                  : 'Add a city when reviewing a person. Company-name hints are available separately and are never treated as locations.'}
            </span>
          </div>
          {!privacyMode && (
            <button
              type="button"
              onClick={() => setDubaiSignalsOnly((current) => !current)}
              className={dubaiSignalsOnly ? 'is-active' : ''}
              aria-pressed={dubaiSignalsOnly}
            >
              {dubaiSignalsOnly && <Check size={14} />} Dubai company hints
            </button>
          )}
        </section>

        <section className="explorer" ref={explorerRef}>
          <aside
            ref={filterPanelRef}
            className={`filter-panel ${filtersOpen ? 'mobile-open' : ''}`}
            role={filtersOpen ? 'dialog' : undefined}
            aria-label="Connection filters"
          >
            <div className="filter-panel-heading">
              <span>
                <SlidersHorizontal size={16} />
                <strong>Filters</strong>
              </span>
              {activeFilterCount > 0 && <b>{activeFilterCount}</b>}
            </div>
            <div className="filter-mobile-title">
              <strong>Filters</strong>
              <button type="button" onClick={() => setFiltersOpen(false)} aria-label="Close filters">
                <X size={18} />
              </button>
            </div>
            <div className="filter-panel-content">
              <FilterSection title="Roles">
                {privacyMode && (
                  <p className="privacy-role-note">
                    <ShieldCheck size={13} /> Broad categories stay visible; raw titles are hidden.
                  </p>
                )}
                <div className="role-filter-list">
                  {ROLE_FILTER_CATEGORIES.map((role) => {
                    const active = selectedRoles.has(role)
                    const count = identifiable.filter((person) =>
                      role === 'Other' ? person.roles.length === 0 : person.roles.includes(role),
                    ).length
                    return (
                      <button
                        type="button"
                        key={role}
                        className={active ? 'active' : ''}
                        aria-pressed={active}
                        onClick={() => {
                          const next = new Set(selectedRoles)
                          if (active) next.delete(role)
                          else next.add(role)
                          setSelectedRoles(next)
                        }}
                      >
                        <span>{role}</span>
                        <span>{count}</span>
                      </button>
                    )
                  })}
                </div>
              </FilterSection>

              <FilterSection title="My progress">
                <div className="select-wrap">
                  <ContactRound size={15} />
                  <select
                    aria-label="My progress"
                    value={outreachStatus}
                    onChange={(event) => setOutreachStatus(event.target.value as OutreachStatusFilter)}
                  >
                    <option value="all">All statuses · {identifiable.length.toLocaleString()}</option>
                    {OUTREACH_STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label} · {outreachStatusCounts.get(option.value)?.toLocaleString() ?? '0'}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} />
                </div>
              </FilterSection>

              <FilterSection title="My last touch">
                <div className="select-wrap">
                  <CalendarDays size={15} />
                  <select
                    aria-label="My last touch"
                    value={outreachActivity}
                    onChange={(event) => setOutreachActivity(event.target.value as OutreachActivityFilter)}
                  >
                    {OUTREACH_ACTIVITY_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label} · {outreachActivityCounts.get(option.value)?.toLocaleString() ?? '0'}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} />
                </div>
              </FilterSection>

              <FilterSection title="Archived conversation">
                <div className="select-wrap">
                  <MessageCircle size={15} />
                  <select
                    aria-label="Archived conversation"
                    value={conversation}
                    onChange={(event) => setConversation(event.target.value as ConversationFilter)}
                  >
                    {conversationFilterOptions.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label} · {conversationCounts[value].toLocaleString()}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} />
                </div>
              </FilterSection>

              <FilterSection title="Archived message recency">
                <div className="select-wrap">
                  <Clock3 size={15} />
                  <select
                    aria-label="Archived message recency"
                    value={recency}
                    onChange={(event) => setRecency(event.target.value as RecencyFilter)}
                  >
                    {RECENCY_FILTER_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label} · {recencyCounts.get(option.value)?.toLocaleString() ?? '0'}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} />
                </div>
              </FilterSection>

              <FilterSection title="Message depth">
                <div className="select-wrap">
                  <MessageCircle size={15} />
                  <select
                    aria-label="Message depth"
                    value={messageDepth}
                    onChange={(event) => setMessageDepth(event.target.value as MessageDepthFilter)}
                  >
                    {MESSAGE_DEPTH_FILTER_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label} · {messageDepthCounts.get(option.value)?.toLocaleString() ?? '0'}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} />
                </div>
              </FilterSection>

              <FilterSection title="Conversation threads">
                <div className="select-wrap">
                  <ListTree size={15} />
                  <select
                    aria-label="Conversation threads"
                    value={threadCount}
                    onChange={(event) => setThreadCount(event.target.value as ThreadCountFilter)}
                  >
                    {THREAD_COUNT_FILTER_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label} · {threadCountCounts.get(option.value)?.toLocaleString() ?? '0'}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} />
                </div>
              </FilterSection>

              <FilterSection title="Last message direction">
                <div className="select-wrap">
                  <MessageCircle size={15} />
                  <select
                    aria-label="Last message direction"
                    value={lastDirection}
                    onChange={(event) => setLastDirection(event.target.value as LastDirectionFilter)}
                  >
                    {LAST_DIRECTION_FILTER_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label} · {lastDirectionCounts.get(option.value)?.toLocaleString() ?? '0'}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} />
                </div>
              </FilterSection>

              <FilterSection title="Location annotation">
                {privacyMode ? (
                  <div className="privacy-filter-note">
                    <EyeOff size={14} /> Hidden in Privacy mode
                  </div>
                ) : (
                  <div className="select-wrap">
                    <MapPin size={15} />
                    <select
                      aria-label="Location annotation"
                      value={locationFilter}
                      onChange={(event) => setLocationFilter(event.target.value)}
                    >
                      <option value="all">All locations</option>
                      <option value="unknown">Not annotated</option>
                      {cityOptions.map((city) => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={14} />
                  </div>
                )}
              </FilterSection>

              {activeFilterCount > 0 && (
                <button type="button" className="clear-filter" onClick={clearFilters}>
                  Clear {countOf(activeFilterCount, 'filter')}
                </button>
              )}
            </div>
            <div className="filter-mobile-footer">
              <button type="button" className="filter-results-button" onClick={() => setFiltersOpen(false)}>
                View{' '}
                <span aria-live="polite" aria-atomic="true">
                  {filtered.length.toLocaleString()} {filtered.length === 1 ? 'result' : 'results'}
                </span>
                <ArrowUpRight size={16} aria-hidden="true" />
              </button>
            </div>
          </aside>

          <div className="results-panel">
            <section className="results-controls" aria-label="Result controls">
              <div className="results-heading">
                <div>
                  <p className="overline">Network explorer</p>
                  <h2>Connections</h2>
                </div>
                <span>
                  <strong>{filtered.length.toLocaleString()}</strong> of {identifiable.length.toLocaleString()}
                </span>
              </div>
              <div className="toolbar">
                <label className="search-box">
                  <Search size={18} />
                  <input
                    aria-label="Search connections"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={
                      privacyMode ? 'Search aliases or normalized roles' : 'Search people, context, or messages'
                    }
                  />
                  {query && (
                    <button type="button" onClick={() => setQuery('')} aria-label="Clear search">
                      <X size={15} />
                    </button>
                  )}
                </label>
                <button type="button" className="mobile-filter-button" onClick={() => setFiltersOpen(true)}>
                  <SlidersHorizontal size={17} /> Filters {activeFilterCount > 0 && <span>{activeFilterCount}</span>}
                </button>
                <label className="sort-control">
                  <ArrowDownUp size={16} />
                  <select
                    aria-label="Sort by"
                    value={sort}
                    onChange={(event) => setSort(event.target.value as SortMode)}
                  >
                    <option value="connected">Recently connected</option>
                    <option value="activity">My recent activity</option>
                    <option value="contacted">Recent archived message</option>
                    <option value="messages">Most messages</option>
                    <option value="name">Name A–Z</option>
                  </select>
                  <ChevronDown size={14} />
                </label>
                <label className="batch-control">
                  <select
                    aria-label="Results per batch"
                    value={batchSize}
                    onChange={(event) => {
                      const nextBatchSize = parseResultBatchSize(event.target.value)
                      setBatchSize(nextBatchSize)
                      setVisibleCount(nextBatchSize)
                    }}
                  >
                    {RESULT_BATCH_SIZES.map((size) => (
                      <option key={size} value={size}>
                        Show {size}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} />
                </label>
              </div>

              {activeFilterCount > 0 && (
                <fieldset className="active-filters" aria-label="Active filters">
                  <span className="active-filters-label">Active</span>
                  {[...selectedRoles].map((role) => (
                    <button
                      type="button"
                      key={role}
                      onClick={() => {
                        const next = new Set(selectedRoles)
                        next.delete(role)
                        setSelectedRoles(next)
                      }}
                    >
                      {role}
                      <span className="sr-only">, remove filter</span>
                      <X size={12} />
                    </button>
                  ))}
                  {outreachStatus !== 'all' && (
                    <button type="button" onClick={() => setOutreachStatus('all')}>
                      {OUTREACH_STATUS_LABELS[outreachStatus]}
                      <span className="sr-only">, remove filter</span>
                      <X size={12} />
                    </button>
                  )}
                  {outreachActivity !== 'all' && (
                    <button type="button" onClick={() => setOutreachActivity('all')}>
                      My activity: {OUTREACH_ACTIVITY_LABELS[outreachActivity]}
                      <span className="sr-only">, remove filter</span>
                      <X size={12} />
                    </button>
                  )}
                  {conversation !== 'all' && (
                    <button type="button" onClick={() => setConversation('all')}>
                      {conversationFilterLabels[conversation]}
                      <span className="sr-only">, remove filter</span>
                      <X size={12} />
                    </button>
                  )}
                  {recency !== 'all' && (
                    <button type="button" onClick={() => setRecency('all')}>
                      {RECENCY_FILTER_LABELS[recency]}
                      <span className="sr-only">, remove filter</span>
                      <X size={12} />
                    </button>
                  )}
                  {messageDepth !== 'all' && (
                    <button type="button" onClick={() => setMessageDepth('all')}>
                      {MESSAGE_DEPTH_FILTER_LABELS[messageDepth]}
                      <span className="sr-only">, remove filter</span>
                      <X size={12} />
                    </button>
                  )}
                  {threadCount !== 'all' && (
                    <button type="button" onClick={() => setThreadCount('all')}>
                      {THREAD_COUNT_FILTER_LABELS[threadCount]}
                      <span className="sr-only">, remove filter</span>
                      <X size={12} />
                    </button>
                  )}
                  {lastDirection !== 'all' && (
                    <button type="button" onClick={() => setLastDirection('all')}>
                      {LAST_DIRECTION_FILTER_LABELS[lastDirection]}
                      <span className="sr-only">, remove filter</span>
                      <X size={12} />
                    </button>
                  )}
                  {!privacyMode && locationFilter !== 'all' && (
                    <button type="button" onClick={() => setLocationFilter('all')}>
                      {locationFilter === 'unknown' ? 'Location: Not annotated' : `Location: ${locationFilter}`}
                      <span className="sr-only">, remove filter</span>
                      <X size={12} />
                    </button>
                  )}
                  {!privacyMode && dubaiSignalsOnly && (
                    <button type="button" onClick={() => setDubaiSignalsOnly(false)}>
                      Dubai company hints
                      <span className="sr-only">, remove filter</span>
                      <X size={12} />
                    </button>
                  )}
                  <button type="button" className="clear-all-filters" onClick={clearFilters}>
                    Clear all
                  </button>
                </fieldset>
              )}
            </section>

            {filtered.length > 0 && (
              <div className="selection-tools">
                <button type="button" onClick={toggleFilteredShortlist} data-selected={allFilteredSelected}>
                  <span className="selection-box" aria-hidden="true">
                    {allFilteredSelected && <Check size={12} />}
                  </span>
                  {allFilteredSelected
                    ? `Deselect ${countOf(filtered.length, 'result')}`
                    : `Select all ${countOf(filtered.length, 'result')}`}
                </button>
                {shortlistIds.size > 0 && <span>{shortlistIds.size.toLocaleString()} selected in total</span>}
              </div>
            )}

            <span className="sr-only" role="status">
              {filtered.length === 0 ? 'No people match this view' : countOf(filtered.length, 'result')}
            </span>

            <div className="people-list">
              <div className="people-head">
                <span>Person</span>
                <span>Role</span>
                <span>Progress &amp; relationship</span>
                <span>Connected</span>
              </div>
              {filtered.slice(0, visibleCount).map((person) => (
                <PersonRow
                  key={person.id}
                  person={person}
                  data={data}
                  annotation={workspace.people[person.id]}
                  privacyMode={privacyMode}
                  privacyAliases={privacyAliases}
                  messageMatchCount={messageMatchCounts.get(person.id) ?? 0}
                  shortlisted={shortlistIds.has(person.id)}
                  onShortlistChange={(selected) => setPersonShortlisted(person.id, selected)}
                  onClick={() => setSelectedId(person.id)}
                />
              ))}
              {filtered.length === 0 && (
                <div className="empty-results">
                  <span className="empty-results-icon">
                    <Search size={23} />
                  </span>
                  <strong>No people match this view</strong>
                  <span>Try removing a filter or broadening your search.</span>
                  <button type="button" onClick={clearFilters}>
                    Clear filters
                  </button>
                </div>
              )}
            </div>

            {filtered.length > 0 && (
              <div className="result-progress">
                <span>
                  Showing <strong>{Math.min(visibleCount, filtered.length).toLocaleString()}</strong> of{' '}
                  {countOf(filtered.length, 'result')}
                </span>
                {visibleCount < filtered.length && (
                  <button
                    type="button"
                    className="load-more"
                    onClick={() =>
                      setVisibleCount((count) => nextVisibleResultCount(count, batchSize, filtered.length))
                    }
                  >
                    Show {Math.min(batchSize, filtered.length - visibleCount).toLocaleString()} more
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      </main>

      <CreatorFooter />

      {shortlistIds.size > 0 && (
        <aside className="shortlist-bar" aria-label="Shortlist actions">
          <span>
            <strong>{shortlistIds.size.toLocaleString()}</strong> selected
          </span>
          <button type="button" className="shortlist-save" onClick={saveCurrentShortlist}>
            <BookmarkPlus size={14} /> Save
          </button>
          <button type="button" className="shortlist-review" onClick={openExport}>
            Review &amp; export
          </button>
          <button
            type="button"
            className="shortlist-clear"
            aria-label="Clear selection"
            onClick={() => setShortlistIds(new Set())}
          >
            Clear
          </button>
        </aside>
      )}

      {exportOpen && (
        <ShortlistExportDialog
          rows={exportRows}
          columns={exportColumns}
          privacyMode={privacyMode}
          notice={exportNotice}
          onCopy={() => void copyShortlist()}
          onDownload={downloadShortlist}
          onClose={() => setExportOpen(false)}
        />
      )}

      {selected && (
        <PersonDrawer
          key={selected.id}
          person={selected}
          data={data}
          annotation={workspace.people[selected.id]}
          privacyMode={privacyMode}
          privacyAliases={privacyAliases}
          messageSearchQuery={privacyMode ? '' : query}
          onAnnotationChange={(draft) => updateAnnotation(selected.id, draft)}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  )
}

function StatCard({
  icon,
  value,
  label,
  detail,
  tone = 'neutral',
}: {
  icon: React.ReactNode
  value: number
  label: string
  detail: string
  tone?: string
}) {
  return (
    <article className={`stat-card tone-${tone}`}>
      <div className="stat-icon">{icon}</div>
      <div>
        <span className="stat-value">{value.toLocaleString()}</span>
        <strong>{label}</strong>
        <small>{detail}</small>
      </div>
    </article>
  )
}

function FilterSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="filter-section">
      <h3>{title}</h3>
      {children}
    </section>
  )
}

function ShortlistExportDialog({
  rows,
  columns,
  privacyMode,
  notice,
  onCopy,
  onDownload,
  onClose,
}: {
  rows: ShortlistRow[]
  columns: readonly ShortlistColumn[]
  privacyMode: boolean
  notice: string
  onCopy: () => void
  onDownload: (format: 'csv' | 'markdown') => void
  onClose: () => void
}) {
  const dialogRef = useModalDialog()

  return (
    <dialog
      ref={dialogRef}
      className="export-layer"
      aria-labelledby="export-heading"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section className="export-dialog">
        <header>
          <div>
            <p className="overline">Selected shortlist</p>
            <h2 id="export-heading">Review before exporting</h2>
            <span>{countOf(rows.length, 'person', 'people')} selected</span>
          </div>
          <button type="button" className="export-close" onClick={onClose} aria-label="Close export preview">
            <X size={18} />
          </button>
        </header>

        <div className={`export-privacy ${privacyMode ? 'is-private' : 'is-visible'}`}>
          {privacyMode ? <ShieldCheck size={18} /> : <Eye size={18} />}
          <div>
            <strong>{privacyMode ? 'Masked export' : 'Real-data export'}</strong>
            <span>
              {privacyMode
                ? 'Names and companies use stable aliases. Profile URLs, locations, and tags are omitted.'
                : 'Real names, profile links, exported profile fields, locations, and tags are included.'}
            </span>
          </div>
        </div>

        <div className="export-exclusions">
          Email addresses, notes, and message content are always excluded from this export.
        </div>

        <section className="export-columns" aria-labelledby="export-columns-heading">
          <h3 id="export-columns-heading">Included columns</h3>
          <div>
            {columns.map((column) => (
              <span key={column.key}>{column.label}</span>
            ))}
          </div>
        </section>

        <section className="export-preview" aria-labelledby="export-preview-heading">
          <div>
            <h3 id="export-preview-heading">Preview</h3>
            {rows.length > 3 && <span>First 3 of {rows.length.toLocaleString()} rows</span>}
          </div>
          {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a scroll container needs focus to scroll by keyboard. */}
          <section className="export-table-wrap" tabIndex={0} aria-label="Export preview table">
            <table>
              <thead>
                <tr>
                  {columns.map((column) => (
                    <th key={column.key}>{column.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 3).map((row) => (
                  <tr key={`${row.name}-${row.company}-${row.connectedOn}`}>
                    {columns.map((column) => (
                      <td key={column.key}>{row[column.key] || '—'}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </section>

        <div role="status">
          {notice && (
            <p className="export-notice">
              <Check size={14} /> {notice}
            </p>
          )}
        </div>

        <footer>
          <button type="button" className="export-copy" onClick={onCopy}>
            <Copy size={15} /> Copy list
          </button>
          <button type="button" onClick={() => onDownload('markdown')}>
            <StickyNote size={15} /> Download Markdown
          </button>
          <button type="button" className="export-primary" onClick={() => onDownload('csv')}>
            <FileDown size={15} /> Download CSV
          </button>
        </footer>
      </section>
    </dialog>
  )
}

export function PersonRow({
  person,
  data,
  annotation,
  privacyMode,
  privacyAliases,
  messageMatchCount = 0,
  shortlisted = false,
  onShortlistChange,
  onClick,
}: {
  person: Connection
  data: ArchiveData
  annotation?: PersonAnnotation
  privacyMode: boolean
  privacyAliases: PrivacyAliases
  messageMatchCount?: number
  shortlisted?: boolean
  onShortlistChange?: (selected: boolean) => void
  onClick: () => void
}) {
  const stats = statsFor(data, person.id)
  const location = annotation?.location?.value
  const outreachStatus = annotation?.outreachStatus?.value ?? 'not-started'
  const lastContactedAt = annotation?.lastContactedAt?.value
  const presentation = personPresentation(person, privacyAliases, privacyMode)
  return (
    <div className={`person-row-wrap ${shortlisted ? 'selected' : ''}`}>
      {onShortlistChange && (
        <label className="person-select" title={`Add ${presentation.name} to shortlist`}>
          <input
            type="checkbox"
            checked={shortlisted}
            onChange={(event) => onShortlistChange(event.target.checked)}
            aria-label={`Select ${presentation.name}`}
          />
          <span aria-hidden="true">{shortlisted && <Check size={12} />}</span>
        </label>
      )}
      <button type="button" className="person-row" onClick={onClick}>
        <span className="person-cell">
          <span className="avatar" aria-hidden="true">
            {presentation.avatar}
          </span>
          <span className="person-name">
            <strong>{presentation.name}</strong>
            <small>
              <Building2 size={13} /> {presentation.company}
            </small>
          </span>
        </span>
        <span className="role-cell">
          <strong>{presentation.position}</strong>
          <span className="tag-row">
            {person.roles.slice(0, 2).map((role) => (
              <span className="role-tag" key={role}>
                {role}
              </span>
            ))}
            {annotation?.tags?.value.length ? (
              <span className="personal-tag">{privacyMode ? 'Private tag' : annotation.tags.value[0]}</span>
            ) : null}
            {location && (
              <span className="location-tag">
                <MapPin size={11} /> {privacyMode ? 'Location hidden' : location}
              </span>
            )}
            {!privacyMode && !location && person.dubaiCompanySignal && (
              <span className="hint-tag">Dubai company hint</span>
            )}
          </span>
        </span>
        <span className="relationship-cell">
          <span className={`status-dot status-${stats.status}`} />
          <span>
            <span className={`outreach-pill outreach-${outreachStatus}`}>{OUTREACH_STATUS_LABELS[outreachStatus]}</span>
            <small className="outreach-date">
              {lastContactedAt ? `Last touch ${formatWorkspaceDate(lastContactedAt)}` : 'No activity logged'}
            </small>
            <strong>{conversationLabels[stats.status]}</strong>
            <small>
              {stats.messageCount
                ? `${countOf(stats.messageCount, 'message')} · ${countOf(stats.conversationCount, 'thread')} · last by ${stats.lastDirection === 'sent' ? 'you' : 'them'} · ${formatDate(stats.lastMessageAt)}`
                : 'No URL match in archive'}
            </small>
            {!privacyMode && messageMatchCount > 0 && (
              <small className="message-match-evidence">
                <Search size={11} /> {messageMatchCount} matching {messageMatchCount === 1 ? 'message' : 'messages'}
              </small>
            )}
          </span>
        </span>
        <span className="date-cell">{formatDate(person.connectedOn, person.connectedOnRaw)}</span>
        <span className="row-arrow" aria-hidden="true">
          ›
        </span>
      </button>
    </div>
  )
}

type DrawerSection = 'progress' | 'annotation'

export function PersonDrawer({
  person,
  data,
  annotation,
  privacyMode,
  privacyAliases,
  messageSearchQuery = '',
  onAnnotationChange,
  onClose,
}: {
  person: Connection
  data: ArchiveData
  annotation?: PersonAnnotation
  privacyMode: boolean
  privacyAliases: PrivacyAliases
  messageSearchQuery?: string
  onAnnotationChange: (draft: AnnotationDraft) => boolean | undefined
  onClose: () => void
}) {
  const stats = statsFor(data, person.id)
  const messages = data.messagesByPerson.get(person.id) ?? []
  const location = annotation?.location?.value ?? ''
  const tags = annotation?.tags?.value ?? []
  const notes = annotation?.notes?.value ?? ''
  const outreachStatus = annotation?.outreachStatus?.value ?? 'not-started'
  const lastContactedAt = annotation?.lastContactedAt?.value ?? ''
  const normalizedMessageSearchQuery = privacyMode ? '' : normalizeSearchQuery(messageSearchQuery)
  const matchingMessageIndexes = useMemo(
    () =>
      normalizedMessageSearchQuery
        ? messages.flatMap((message, index) =>
            messageMatchesSearch(message, normalizedMessageSearchQuery) ? [index] : [],
          )
        : [],
    [messages, normalizedMessageSearchQuery],
  )
  const matchingMessageIndexSet = useMemo(() => new Set(matchingMessageIndexes), [matchingMessageIndexes])
  const firstMatchingMessageIndex = matchingMessageIndexes[0] ?? -1
  const firstMessageMatchRef = useRef<HTMLElement>(null)
  const [messageJumpPending, setMessageJumpPending] = useState(false)
  const [draftLocation, setDraftLocation] = useState(location)
  const [draftTags, setDraftTags] = useState(tags.join(', '))
  const [draftNotes, setDraftNotes] = useState(notes)
  const [draftOutreachStatus, setDraftOutreachStatus] = useState<OutreachStatus>(outreachStatus)
  const [draftLastContactedAt, setDraftLastContactedAt] = useState(lastContactedAt)
  const [messageLimit, setMessageLimit] = useState(8)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'profile' | 'messages' | 'error'>('idle')
  const [saveResult, setSaveResult] = useState<{ section: DrawerSection; ok: boolean } | null>(null)
  const dialogRef = useModalDialog()
  const presentation = personPresentation(person, privacyAliases, privacyMode)
  const externalUrl = privacyMode ? '' : linkedInUrl(person.profileUrl)
  const parsedDraftTags = [
    ...new Set(
      draftTags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
    ),
  ]
  const annotationDates = [
    annotation?.location?.updatedAt,
    annotation?.tags?.updatedAt,
    annotation?.notes?.updatedAt,
    annotation?.outreachStatus?.updatedAt,
    annotation?.lastContactedAt?.updatedAt,
  ].filter((value): value is string => Boolean(value))
  const annotationUpdatedAt = annotationDates.length
    ? new Date(Math.max(...annotationDates.map((value) => Date.parse(value))))
    : null
  const annotationChanged =
    draftLocation.trim() !== location || parsedDraftTags.join('|') !== tags.join('|') || draftNotes.trim() !== notes
  const outreachChanged = draftOutreachStatus !== outreachStatus || draftLastContactedAt.trim() !== lastContactedAt

  const saveDraft = (section: DrawerSection) => {
    const saved = onAnnotationChange({
      location: draftLocation,
      tags: parsedDraftTags,
      notes: draftNotes,
      outreachStatus: draftOutreachStatus,
      lastContactedAt: draftLastContactedAt,
    })
    setSaveResult({ section, ok: saved !== false })
  }

  const saveStatus = (section: DrawerSection) => {
    const result = saveResult?.section === section ? saveResult : null
    const changed = section === 'progress' ? outreachChanged : annotationChanged
    return (
      <p className={`drawer-save-status ${result?.ok === false ? 'is-error' : ''}`} role="status">
        {result?.ok === false
          ? 'Changes not saved in this browser. Export the workspace to keep a copy.'
          : result && !changed
            ? 'Changes saved.'
            : ''}
      </p>
    )
  }

  const requestClose = () => {
    const unsaved = outreachChanged || (!privacyMode && annotationChanged)
    if (unsaved && !window.confirm('Discard unsaved changes to this person?')) return
    onClose()
  }

  useEffect(() => {
    if (!messageJumpPending || !firstMessageMatchRef.current) return
    const frame = window.requestAnimationFrame(() => {
      firstMessageMatchRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' })
      setMessageJumpPending(false)
    })
    return () => window.cancelAnimationFrame(frame)
  }, [messageJumpPending])

  const jumpToFirstMessageMatch = () => {
    if (firstMatchingMessageIndex < 0) return
    if (firstMatchingMessageIndex < messageLimit && firstMessageMatchRef.current) {
      firstMessageMatchRef.current.scrollIntoView({ behavior: scrollBehavior(), block: 'center' })
      return
    }
    setMessageJumpPending(true)
    setMessageLimit(firstMatchingMessageIndex + 1)
  }

  const copyPersonCard = async (includeMessages = false) => {
    try {
      await navigator.clipboard.writeText(
        personCardToCopyText({ person, presentation, stats, messages, annotation, privacyMode, includeMessages }),
      )
      setCopyStatus(includeMessages ? 'messages' : 'profile')
    } catch {
      setCopyStatus('error')
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="drawer-layer"
      aria-label={`${presentation.name} details`}
      onCancel={(event) => {
        event.preventDefault()
        requestClose()
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        requestClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose()
      }}
    >
      <div className="person-drawer">
        <button type="button" className="drawer-close" onClick={requestClose} aria-label="Close relationship details">
          <X size={19} />
        </button>
        <div className="drawer-profile">
          <div className="avatar avatar-large" aria-hidden="true">
            {presentation.avatar}
          </div>
          <div>
            <h2>{presentation.name}</h2>
            <p>
              {presentation.position}
              {presentation.company !== 'Company unavailable' ? ` at ${presentation.company}` : ''}
            </p>
          </div>
        </div>
        <div className="drawer-tags">
          {person.roles.map((role) => (
            <span className="role-tag" key={role}>
              {role}
            </span>
          ))}
          {privacyMode && annotation && <span className="personal-tag">Private context hidden</span>}
          {!privacyMode && person.dubaiCompanySignal && <span className="hint-tag">Company mentions Dubai</span>}
        </div>
        <div className="drawer-actions">
          {externalUrl && (
            <a href={externalUrl} target="_blank" rel="noreferrer">
              Open LinkedIn <ArrowUpRight size={15} />
            </a>
          )}
          <span>
            <CalendarDays size={15} /> Connected {formatDate(person.connectedOn, person.connectedOnRaw)}
          </span>
          <div className="drawer-copy-buttons">
            <button type="button" className="drawer-copy" onClick={() => void copyPersonCard()}>
              {copyStatus === 'profile' ? <Check size={15} /> : <Copy size={15} />}
              {copyStatus === 'profile' ? 'Profile copied' : 'Copy profile'}
            </button>
            <button
              type="button"
              className="drawer-copy"
              onClick={() => void copyPersonCard(true)}
              disabled={privacyMode || messages.length === 0}
            >
              {copyStatus === 'messages' ? <Check size={15} /> : <MessageCircle size={15} />}
              {copyStatus === 'messages' ? 'Messages copied' : 'Copy with messages'}
            </button>
          </div>
        </div>
        {(privacyMode || messages.length === 0) && (
          <p className="drawer-copy-reason">
            {privacyMode ? 'Turn off Privacy mode to copy message contents.' : 'No messages are available to copy.'}
          </p>
        )}
        <p className={`drawer-copy-status ${copyStatus === 'error' ? 'is-error' : ''}`} aria-live="polite">
          {copyStatus === 'profile'
            ? privacyMode
              ? 'Profile copied with identifying details and private content omitted.'
              : 'Profile copied as structured Markdown.'
            : copyStatus === 'messages'
              ? `Profile and ${countOf(messages.length, 'message')} copied oldest to newest.`
              : copyStatus === 'error'
                ? 'Could not access the clipboard. Check this browser’s clipboard permission.'
                : ''}
        </p>

        <section className="outreach-editor">
          <div className="context-editor-heading">
            <ContactRound size={18} />
            <span>
              <strong>Conversation progress</strong>
              <small>Use this to remember who to work next. Saved in your local workspace.</small>
            </span>
          </div>
          <div className="outreach-fields">
            <label>
              <span>Status</span>
              <select
                value={draftOutreachStatus}
                onChange={(event) => setDraftOutreachStatus(event.target.value as OutreachStatus)}
              >
                {OUTREACH_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="outreach-field">
              <label htmlFor="last-touch">Last touch</label>
              <span className="date-input-row">
                <input
                  id="last-touch"
                  type="date"
                  value={draftLastContactedAt}
                  max={localDateValue()}
                  onChange={(event) => {
                    setDraftLastContactedAt(event.target.value)
                    if (event.target.value && draftOutreachStatus === 'not-started') {
                      setDraftOutreachStatus('contacted')
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setDraftLastContactedAt(localDateValue())
                    if (draftOutreachStatus === 'not-started') setDraftOutreachStatus('contacted')
                  }}
                >
                  Today
                </button>
              </span>
            </div>
          </div>
          <div className="context-editor-footer">
            <small>
              {lastContactedAt ? `Last touch ${formatWorkspaceDate(lastContactedAt)}` : 'No activity logged yet'}
            </small>
            <button type="button" onClick={() => saveDraft('progress')} disabled={!outreachChanged}>
              <Check size={15} /> Save progress
            </button>
          </div>
          {saveStatus('progress')}
        </section>

        {privacyMode ? (
          <section className="privacy-redaction-card">
            <EyeOff size={20} />
            <div>
              <strong>Private context hidden</strong>
              <span>Locations, tags, and notes are not rendered while Privacy mode is active.</span>
            </div>
          </section>
        ) : (
          <section className="context-editor">
            <div className="context-editor-heading">
              <StickyNote size={18} />
              <span>
                <strong>Your context</strong>
                <small>Saved locally and included in workspace exports.</small>
              </span>
            </div>
            <div className="context-fields">
              <label>
                <span>
                  <MapPin size={13} /> Location
                </span>
                <input
                  value={draftLocation}
                  onChange={(event) => setDraftLocation(event.target.value)}
                  placeholder="e.g. Dubai"
                />
              </label>
              <label>
                <span>
                  <Tags size={13} /> Tags
                </span>
                <input
                  value={draftTags}
                  onChange={(event) => setDraftTags(event.target.value)}
                  placeholder="investor, fintech, met at GITEX"
                />
              </label>
              <label>
                <span>Notes</span>
                <textarea
                  value={draftNotes}
                  onChange={(event) => setDraftNotes(event.target.value)}
                  placeholder="Private notes about this relationship…"
                  rows={3}
                />
              </label>
            </div>
            <div className="context-editor-footer">
              <small>
                {annotationUpdatedAt ? `Last updated ${formatDate(annotationUpdatedAt)}` : 'No annotation yet'}
              </small>
              <button type="button" onClick={() => saveDraft('annotation')} disabled={!annotationChanged}>
                <Check size={15} /> Save annotation
              </button>
            </div>
            {saveStatus('annotation')}
          </section>
        )}

        <section className="conversation-section">
          <div className="section-title-row">
            <div>
              <p className="overline">Conversation</p>
              <h3>{conversationLabels[stats.status]}</h3>
            </div>
            {stats.messageCount > 0 && (
              <span className={`conversation-badge status-${stats.status}`}>
                {countOf(stats.messageCount, 'message')}
              </span>
            )}
          </div>
          {stats.messageCount > 0 ? (
            <>
              {matchingMessageIndexes.length > 0 && (
                <button type="button" className="message-search-summary" onClick={jumpToFirstMessageMatch}>
                  <Search size={15} />
                  <span>
                    <strong>
                      {matchingMessageIndexes.length} matching{' '}
                      {matchingMessageIndexes.length === 1 ? 'message' : 'messages'}
                    </strong>
                    Jump to first match
                  </span>
                </button>
              )}
              <div className="conversation-metrics">
                <div>
                  <strong>{stats.sentCount}</strong>
                  <span>Sent</span>
                </div>
                <div>
                  <strong>{stats.receivedCount}</strong>
                  <span>Received</span>
                </div>
                <div>
                  <strong>{stats.conversationCount}</strong>
                  <span>Threads</span>
                </div>
                <div>
                  <strong>{formatDate(stats.lastMessageAt)}</strong>
                  <span>Last contact</span>
                </div>
              </div>
              {privacyMode ? (
                <div className="private-message-summary">
                  <EyeOff size={20} />
                  <div>
                    <strong>
                      {stats.messageCount.toLocaleString()} archived{' '}
                      {stats.messageCount === 1 ? 'message is' : 'messages are'} hidden
                    </strong>
                    <span>
                      Privacy mode replaces the conversation with this summary. Direction, thread count, and contact
                      dates remain visible above.
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  <div className="message-list">
                    {messages.slice(0, messageLimit).map((message, index) => {
                      const messageIsMatch = matchingMessageIndexSet.has(index)
                      return (
                        <article
                          className={`message-card ${message.direction} ${messageIsMatch ? 'search-match' : ''}`}
                          // biome-ignore lint/suspicious/noArrayIndexKey: LinkedIn messages have no unique ID; the index disambiguates identical exported rows.
                          key={`${message.conversationId}-${message.dateRaw}-${index}`}
                          ref={messageIsMatch && index === firstMatchingMessageIndex ? firstMessageMatchRef : undefined}
                        >
                          <header>
                            <strong>{message.direction === 'sent' ? 'You' : presentation.name}</strong>
                            <time>{formatDate(message.date)}</time>
                          </header>
                          {message.subject && (
                            <b>
                              <HighlightedText text={message.subject} query={messageSearchQuery} />
                            </b>
                          )}
                          <MessageContent
                            content={message.content || 'Attachment or empty message'}
                            highlight={messageSearchQuery}
                          />
                          {message.attachmentUrl.startsWith('https://') && (
                            <a href={message.attachmentUrl} target="_blank" rel="nofollow noopener noreferrer">
                              Attachment link <ArrowUpRight size={12} />
                            </a>
                          )}
                        </article>
                      )
                    })}
                  </div>
                  {messageLimit < messages.length && (
                    <button
                      type="button"
                      className="show-messages"
                      onClick={() => setMessageLimit((value) => value + 20)}
                    >
                      Show earlier messages
                    </button>
                  )}
                </>
              )}
            </>
          ) : (
            <div className="no-conversation">
              <MessageCircle size={23} />
              <strong>No conversation found</strong>
              <span>
                This means no matching profile URL appeared in the exported message history. It is not proof that you
                have never spoken elsewhere.
              </span>
            </div>
          )}
        </section>
      </div>
    </dialog>
  )
}

export default function App() {
  const [session, setSession] = useState<{ data: ArchiveData; isDemo: boolean } | null>(null)

  return session ? (
    <Dashboard data={session.data} isDemo={session.isDemo} onReset={() => setSession(null)} />
  ) : (
    <ImportScreen
      onImport={async (file) =>
        setSession({
          data: await parseLinkedInArchive(await file.arrayBuffer(), file.name),
          isDemo: false,
        })
      }
      onDemo={() => setSession({ data: createDemoData(), isDemo: true })}
    />
  )
}
