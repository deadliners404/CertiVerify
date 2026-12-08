import { useEffect, useRef, useState } from 'react';
import { MessageSquare, X, Send, Sparkles } from 'lucide-react';
import api from '../lib/api.js';
import { AIBadge } from './ui.jsx';

const STARTERS = ['Which documents can I get?', 'What files does a bonafide need?', 'How does verification work?', 'Where is my application?'];

// Minimal **bold** + line-break renderer so answers stay readable without a
// markdown dependency.
const Rich = ({ text }) => (
  <>
    {String(text).split('\n').map((line, index) => (
      <p key={index} className={line.trim() === '' ? 'h-1.5' : 'leading-relaxed'}>
        {line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
          part.startsWith('**') && part.endsWith('**') ? (
            <strong key={i} className="font-semibold text-ink-950">{part.slice(2, -2)}</strong>
          ) : (
            <span key={i}>{part}</span>
          )
        )}
      </p>
    ))}
  </>
);

export default function AiChat() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState(STARTERS);
  const [source, setSource] = useState('local');
  const statusChecked = useRef(false);
  const listRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    if (!statusChecked.current) {
      statusChecked.current = true;
      api.get('/ai/status')
        .then((s) => {
          if (s?.cloud?.configured && !s?.cloud?.lastError) setSource('cloud');
        })
        .catch(() => {});
    }
    if (messages.length === 0) {
      setMessages([
        {
          role: 'assistant',
          text: 'Hi — I can explain the documents this office issues, the files each one needs, how to apply, and how verification works. What do you need?'
        }
      ]);
    }
  }, [open, messages.length]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, busy]);

  const send = async (question) => {
    const text = (question ?? input).trim();
    if (!text || busy) return;

    setMessages((list) => [...list, { role: 'user', text }]);
    setInput('');
    setBusy(true);

    try {
      const res = await api.post('/ai/assistant', { question: text });
      setSource(res.source);
      setSuggestions(res.suggestions || []);
      setMessages((list) => [...list, { role: 'assistant', text: res.answer, note: res.cloudNote || null }]);
    } catch (err) {
      setMessages((list) => [...list, { role: 'assistant', text: `I could not reach the office service. ${err.message}`, error: true }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen((v) => !v)}
        className="group fixed bottom-5 right-5 z-[70] flex h-13 w-13 items-center justify-center rounded-2xl brand-gradient text-white shadow-glow transition-transform duration-300 hover:scale-105 active:scale-95"
        style={{ height: 52, width: 52 }}
        aria-label={open ? 'Close assistant' : 'Open AI assistant'}
      >
        <span className="absolute inset-0 animate-pulse-glow rounded-2xl bg-brand-500/40 blur-lg" />
        {open ? <X className="relative h-5 w-5" /> : <MessageSquare className="relative h-5 w-5" />}
      </button>

      {open && (
        <div className="animate-scale-in fixed bottom-20 right-4 z-[70] flex h-[520px] w-[calc(100vw-2rem)] max-w-[380px] flex-col overflow-hidden rounded-glass border border-ink-200 bg-surface/95 shadow-lift backdrop-blur-2xl">
          <div className="flex items-center gap-2.5 border-b border-ink-200/70 bg-gradient-to-r from-brand-500/15 to-brand-300/10 px-4 py-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl brand-gradient text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="flex-1">
              <p className="text-[13px] font-bold text-ink-950">Office assistant</p>
              <p className="text-[10.5px] text-ink-500">Answers from this institute's records</p>
            </div>
            <AIBadge source={source} />
          </div>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4 scrollbar-thin">
            {messages.map((message, index) => (
              <div key={index} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[12.5px] ${
                    message.role === 'user'
                      ? 'rounded-br-md brand-gradient text-white'
                      : message.error
                        ? 'rounded-bl-md border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                        : 'rounded-bl-md border border-ink-200/70 bg-surface-2/85 text-ink-700'
                  }`}
                >
                  <Rich text={message.text} />
                  {message.note && (
                    <p className="mt-1.5 border-t border-ink-200/60 pt-1 text-[10.5px] text-ink-500">
                      Cloud AI unavailable — answered locally.
                    </p>
                  )}
                </div>
              </div>
            ))}

            {busy && (
              <div className="flex justify-start">
                <div className="flex items-center gap-1 rounded-2xl rounded-bl-md border border-ink-200/70 bg-surface-2/85 px-3.5 py-3">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-400" style={{ animationDelay: `${i * 120}ms` }} />
                  ))}
                </div>
              </div>
            )}
          </div>

          {suggestions.length > 0 && !busy && (
            <div className="flex flex-wrap gap-1.5 border-t border-ink-200/70 px-3 py-2">
              {suggestions.slice(0, 3).map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => send(suggestion)}
                  className="rounded-full border border-ink-200 bg-surface-2 px-2.5 py-1 text-[10.5px] font-medium text-ink-700 transition-colors hover:border-brand-400/50 hover:text-brand-600 dark:hover:text-brand-300"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => { e.preventDefault(); send(); }}
            className="flex items-center gap-2 border-t border-ink-200/70 p-2.5"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about a document…"
              className="field h-9 flex-1 py-0 text-[12.5px]"
              aria-label="Ask the assistant"
            />
            <button
              type="submit"
              disabled={!input.trim() || busy}
              className="flex h-9 w-9 items-center justify-center rounded-lg brand-gradient text-white transition-opacity disabled:opacity-40"
              aria-label="Send"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
