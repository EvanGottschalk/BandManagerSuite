'use client';

import { MessageCircleQuestion, Plus, X } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  useTransition,
  type ReactNode,
} from 'react';
import { CHAT_COPY, FORM_COPY } from '@config/copy';
import { GUIDE_PANEL, ICON_SIZE } from '@config/ui_config';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { ThreeDotLoader } from '@/components/ui/ThreeDotLoader';
import type { ChatSectionId } from '@/lib/ai/chat';
import { cn } from '@/lib/cn';
import { loadGuideChatAction, type GuideChatState } from '@/server/ai/chat/actions';
import { ChatPanel, type ChatPanelProps } from './ChatPanel';

// A section's guide chat in a side panel: docked on the right from lg up, a bottom sheet below.
// The page header gets a toggle (GuideToggle); the section's content goes inside GuideDock.

export type GuideConfig = {
  section: ChatSectionId;
  copy: {
    open: string;
    close: string;
    title: string;
    newChat: string;
    history: string;
    loading: string;
    placeholder: string;
  };
  empty: ChatPanelProps['empty'];
};

type GuideState = {
  open: boolean;
  setOpen: (open: boolean) => void;
  wide: boolean | null; // Docked layout (lg+); null until known in the browser
  bandId: string;
  canWrite: boolean;
  config: GuideConfig;
};
const GuideContext = createContext<GuideState | null>(null);

function useGuide() {
  const ctx = useContext(GuideContext);
  if (!ctx) throw new Error('Guide components must be inside GuideProvider');
  return ctx;
}

// Browser state read with useSyncExternalStore (the server renders the guide closed).
const STORED_EVENT = 'bms-guide-stored';
function subscribeWide(onChange: () => void) {
  const query = window.matchMedia(GUIDE_PANEL.dockMediaQuery);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
function subscribeStored(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(STORED_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(STORED_EVENT, onChange);
  };
}
const readWide = () => window.matchMedia(GUIDE_PANEL.dockMediaQuery).matches;
const readStored = () => window.localStorage.getItem(GUIDE_PANEL.storageKey) === '1';

export function GuideProvider({
  bandId,
  canWrite,
  config,
  children,
}: {
  bandId: string;
  canWrite: boolean;
  config: GuideConfig;
  children: ReactNode;
}) {
  const wide = useSyncExternalStore(subscribeWide, readWide, () => null);
  // Docked: open/closed is remembered. Sheet (small screens): opens only when asked.
  const stored = useSyncExternalStore(subscribeStored, readStored, () => false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const open = wide ? stored : sheetOpen;
  const setOpen = useCallback(
    (value: boolean) => {
      if (!wide) return setSheetOpen(value);
      window.localStorage.setItem(GUIDE_PANEL.storageKey, value ? '1' : '0');
      window.dispatchEvent(new Event(STORED_EVENT));
    },
    [wide],
  );
  return <GuideContext.Provider value={{ open, setOpen, wide, bandId, canWrite, config }}>{children}</GuideContext.Provider>;
}

/** The header button that opens (or closes) the guide. */
export function GuideToggle() {
  const { open, setOpen, config } = useGuide();
  return (
    <Button variant={open ? 'primary' : 'secondary'} size="sm" onClick={() => setOpen(!open)} aria-expanded={open}>
      <MessageCircleQuestion size={ICON_SIZE.button} />
      {open ? config.copy.close : config.copy.open}
    </Button>
  );
}

/** The section's content, with the guide docked beside it (lg+) or as a sheet (smaller). */
export function GuideDock({ children }: { children: ReactNode }) {
  const { open, setOpen, wide, config } = useGuide();
  return (
    <div className="flex items-start gap-6">
      <div className="min-w-0 flex-1">{children}</div>
      {open && wide && (
        <aside aria-label={config.copy.title} className={cn('flex flex-col', GUIDE_PANEL.dockClasses)}>
          <Card className="flex h-full min-h-0 flex-col gap-3 p-4">
            <GuideChat onClose={() => setOpen(false)} />
          </Card>
        </aside>
      )}
      {wide === false && (
        <Modal open={open} onOpenChange={setOpen} title={config.copy.title}>
          <div className={cn('flex flex-col gap-3', GUIDE_PANEL.sheetChatClasses)}>
            <GuideChat />
          </div>
        </Modal>
      )}
    </div>
  );
}

const NEW_CHAT = '';

/** Thread picker, new chat, and the chat itself. Loads its own messages after each turn. */
function GuideChat({ onClose }: { onClose?: () => void }) {
  const { bandId, canWrite, config } = useGuide();
  const [state, setState] = useState<GuideChatState | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  const load = useCallback(
    (threadId: string | null) => {
      startTransition(async () => {
        const next = await loadGuideChatAction(bandId, config.section, threadId);
        if (next) setState(next);
        else setFailed(true);
      });
    },
    [bandId, config.section],
  );
  useEffect(() => load(null), [load]);

  const threadId = state?.thread?.id ?? null;
  const onTurnEnd = useCallback((id: string | null) => load(id ?? NEW_CHAT), [load]);
  const threadHref = useCallback(() => '', []);

  return (
    <>
      <div className="flex items-center gap-2">
        {onClose && <h2 className="min-w-0 flex-1 truncate text-lg font-semibold italic tracking-tight">{config.copy.title}</h2>}
        {state && state.threads.length > 0 && (
          <SelectField
            label={config.copy.history}
            hideLabel
            options={[
              ...(threadId ? [] : [{ value: NEW_CHAT, label: config.copy.newChat }]),
              ...state.threads.map((t) => ({ value: t.id, label: t.title })),
            ]}
            value={threadId ?? NEW_CHAT}
            onChange={(e) => load(e.target.value)}
            disabled={pending}
            className={cn('min-w-0 [&_select]:h-9 [&_select]:text-xs', onClose ? 'w-40' : 'flex-1')}
          />
        )}
        {canWrite && threadId && (
          <Button variant="ghost" size="sm" onClick={() => load(NEW_CHAT)} aria-label={config.copy.newChat} title={config.copy.newChat}>
            <Plus size={ICON_SIZE.button} />
          </Button>
        )}
        {onClose && (
          <Button variant="ghost" size="sm" onClick={onClose} aria-label={FORM_COPY.close}>
            <X size={ICON_SIZE.button} />
          </Button>
        )}
      </div>
      <div className="min-h-0 flex-1">
        {failed ? (
          <Notice tone="danger">{CHAT_COPY.loadFailed}</Notice>
        ) : !state ? (
          <ThreeDotLoader label={config.copy.loading} className="py-6" />
        ) : (
          <ChatPanel
            key={threadId ?? NEW_CHAT}
            bandId={bandId}
            section={config.section}
            threadId={threadId}
            items={state.thread?.items ?? []}
            lastRowId={state.thread?.lastRowId ?? null}
            canWrite={canWrite}
            threadHref={threadHref}
            placeholder={config.copy.placeholder}
            empty={config.empty}
            onTurnEnd={onTurnEnd}
            compact
          />
        )}
      </div>
    </>
  );
}
