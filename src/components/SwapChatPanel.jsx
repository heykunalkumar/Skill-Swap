import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowLeftRight, MessageSquare, Send, X } from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  db,
  getFriendlyFirestoreMessage,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { LIMITS } from '../types';

function parseMessage(id, data) {
  return {
    messageId: typeof data.messageId === 'string' ? data.messageId : id,
    swapId: typeof data.swapId === 'string' ? data.swapId : '',
    senderId: typeof data.senderId === 'string' ? data.senderId : '',
    senderName: typeof data.senderName === 'string' ? data.senderName : 'Member',
    text: typeof data.text === 'string' ? data.text : '',
    createdAt: data.createdAt ?? null,
  };
}

function formatMessageTime(ts) {
  if (!ts || typeof ts.toDate !== 'function') return 'Sending...';
  try {
    return ts.toDate().toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Just now';
  }
}

export function SwapChatPanel({
  swap,
  currentUserId,
  currentUserName,
  onClose,
}) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [sendError, setSendError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef(null);

  const isIncoming = swap.toUserId === currentUserId;
  const partnerName = isIncoming ? swap.fromUserName : swap.toUserName;
  const yourSkill = isIncoming ? swap.requestSkill : swap.offerSkill;
  const theirSkill = isIncoming ? swap.offerSkill : swap.requestSkill;

  const isChatOpen = swap.status === 'accepted' || swap.status === 'completed';

  useEffect(() => {
    if (!isChatOpen) {
      setLoading(false);
      setLoadError('Chat is only available after a swap request is accepted.');
      return;
    }

    setLoading(true);
    setLoadError('');
    const messagesPath = `swaps/${swap.swapId}/messages`;
    const liveQuery = query(
      collection(db, messagesPath),
      orderBy('createdAt', 'asc'),
      limit(100)
    );

    const unsubscribe = onSnapshot(
      liveQuery,
      (snapshot) => {
        const rows = snapshot.docs.map((d) => parseMessage(d.id, d.data()));
        setMessages(rows);
        setLoading(false);
      },
      (err) => {
        setLoadError(getFriendlyFirestoreMessage(err));
        setLoading(false);
        try {
          handleFirestoreError(err, OperationType.LIST, messagesPath);
        } catch {
          // Logged via handleFirestoreError
        }
      }
    );

    return unsubscribe;
  }, [swap.swapId, isChatOpen]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSend = async (e) => {
    e.preventDefault();
    const cleanText = draft.trim().slice(0, LIMITS.CHAT_MESSAGE_MAX);
    if (!cleanText || sending || !isChatOpen) return;

    setSending(true);
    setSendError('');
    const messagesPath = `swaps/${swap.swapId}/messages`;
    const newRef = doc(collection(db, messagesPath));
    const docPath = `${messagesPath}/${newRef.id}`;

    try {
      await setDoc(newRef, {
        messageId: newRef.id,
        swapId: swap.swapId,
        senderId: currentUserId,
        senderName: (currentUserName.trim() || 'Member').slice(0, LIMITS.NAME_MAX),
        text: cleanText,
        createdAt: serverTimestamp(),
      });
      setDraft('');
    } catch (err) {
      setSendError(getFriendlyFirestoreMessage(err));
      try {
        handleFirestoreError(err, OperationType.CREATE, docPath);
      } catch {
        // Logged via handleFirestoreError
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="swap-chat-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-[2px] sm:p-4"
    >
      <div className="w-full sm:max-w-lg h-[90vh] sm:h-[620px] max-h-[90vh] bg-white sm:rounded-2xl rounded-t-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-white shrink-0">
          <div className="min-w-0">
            <h2 id="swap-chat-title" className="text-lg font-bold text-slate-950 truncate">
              Chat with {partnerName}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <span>You teach {yourSkill}</span>
              <ArrowLeftRight className="w-3.5 h-3.5 text-blue-700 shrink-0" aria-hidden="true" />
              <span>You learn {theirSkill}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            className="p-2 -mr-1 -mt-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 bg-slate-50 space-y-3">
          {loading && (
            <p className="text-sm text-slate-500 text-center py-8">Loading messages...</p>
          )}

          {!loading && loadError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 text-red-700 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
          )}

          {!loading && !loadError && messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center py-10 px-4">
              <MessageSquare className="w-8 h-8 text-blue-700 mb-3" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-900">Start your conversation</p>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 max-w-xs">
                Your swap request is accepted. Send a message to plan how and when you want to
                learn together.
              </p>
            </div>
          )}

          {!loading &&
            !loadError &&
            messages.map((msg) => {
              const isMine = msg.senderId === currentUserId;
              return (
                <div
                  key={msg.messageId}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap ${
                      isMine
                        ? 'bg-blue-700 text-white rounded-br-sm'
                        : 'bg-white text-slate-900 border border-slate-200 rounded-bl-sm'
                    }`}
                  >
                    {msg.text}
                  </div>
                  <span className="mt-1 px-1 text-[11px] text-slate-400">
                    {isMine ? 'You' : msg.senderName} · {formatMessageTime(msg.createdAt)}
                  </span>
                </div>
              );
            })}
          <div ref={endRef} />
        </div>

        <form
          onSubmit={handleSend}
          className="px-4 py-3 border-t border-slate-200 bg-white shrink-0 space-y-2"
        >
          {sendError && (
            <div
              role="alert"
              className="flex items-start gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
            >
              <AlertCircle className="w-3.5 h-3.5 text-red-700 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{sendError}</span>
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={LIMITS.CHAT_MESSAGE_MAX}
              placeholder={`Message ${partnerName}...`}
              aria-label={`Message ${partnerName}`}
              disabled={!isChatOpen || sending}
              className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none disabled:bg-slate-100"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending || !isChatOpen}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>{sending ? 'Sending' : 'Send'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
