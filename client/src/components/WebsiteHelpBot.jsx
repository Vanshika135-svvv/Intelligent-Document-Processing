import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';

export default function WebsiteHelpBot() {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      sender: 'bot',
      text: 'Hi! I can help you explore the platform, upload bills/PDFs, or jump straight to your Dashboard or Workspace.'
    }
  ]);
  const [input, setInput] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  const quickPrompts = [
    { label: 'Upload a bill/PDF', query: 'How do I upload a bill or PDF?' },
    { label: 'Ask past bills (RAG)', query: 'How does past-month RAG search work?' },
    { label: 'Open Workspace →', route: '/workspace' },
    { label: 'Go to Dashboard →', route: '/dashboard' }
  ];

  const handleSend = (textToSend) => {
    const query = (textToSend ?? input).trim();
    if (!query) return;

    setMessages((prev) => [...prev, { sender: 'user', text: query }]);
    setInput('');

    setTimeout(() => {
      let reply =
        'You can use the top navigation bar or click "Open Workspace" below to upload invoices and ask RAG questions.';
      const q = query.toLowerCase();

      if (q.includes('upload') || q.includes('bill') || q.includes('pdf') || q.includes('image')) {
        reply =
          'Click "Upload a Bill" to open the Workspace, then drop any receipt image (JPG/PNG/WEBP) or PDF. Our layout-aware AI extracts totals, dates, vendors, and line items automatically.';
      } else if (q.includes('rag') || q.includes('past') || q.includes('month') || q.includes('year') || q.includes('search')) {
        reply =
          'Every uploaded bill is saved and indexed with 384-D vectors in MongoDB Atlas. In the Workspace RAG Chat Room, you can ask about totals, items, vendors, or dates from weeks, months, or a year back.';
      } else if (q.includes('dashboard') || q.includes('history')) {
        reply =
          'The Merchant Dashboard shows all your processed documents, statuses, and quick access to reopen any saved bill.';
      } else if (q.includes('export') || q.includes('json') || q.includes('table')) {
        reply =
          'After uploading a document in the Workspace, switch between Key-Values, Line Items, KV JSON, and Full JSON, or click "Export JSON" to download structured data.';
      }

      setMessages((prev) => [...prev, { sender: 'bot', text: reply }]);
    }, 350);
  };

  const handleQuickAction = (item) => {
    if (item.route) {
      navigate(item.route);
      setIsOpen(false);
    } else if (item.query) {
      handleSend(item.query);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 font-sans">
      {!isOpen ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-3 rounded-full shadow-2xl shadow-indigo-600/30 flex items-center gap-2 text-xs font-bold transition hover:scale-105"
        >
          <span>💬</span>
          <span className="hidden sm:inline">Need Help?</span>
        </button>
      ) : (
        <div className="bg-slate-900 border border-slate-700 w-80 sm:w-96 h-[28rem] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          <div className="bg-indigo-600 text-white px-4 py-3 flex justify-between items-center">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider block">
                Merchant Guide Bot
              </span>
              <span className="text-[10px] text-indigo-100">
                Explore features &amp; quick navigation
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-white hover:text-slate-200 font-bold text-sm px-1"
            >
              ✕
            </button>
          </div>

          <div className="flex-1 p-3.5 overflow-y-auto space-y-2.5 bg-slate-950 text-xs">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`p-2.5 rounded-xl max-w-[85%] leading-relaxed ${
                    m.sender === 'user'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-800 border border-slate-700 text-slate-200'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>

          <div className="p-2.5 bg-slate-900 border-t border-slate-800 flex flex-wrap gap-1.5">
            {quickPrompts.map((item, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleQuickAction(item)}
                className="text-[10px] font-medium bg-slate-800 hover:bg-indigo-600/30 text-indigo-300 border border-slate-700/80 px-2.5 py-1 rounded-md transition"
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="p-2.5 bg-slate-900 border-t border-slate-800 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder="Ask how to use the platform..."
              className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              onClick={() => handleSend()}
              className="bg-indigo-600 hover:bg-indigo-500 text-white px-3.5 py-1.5 rounded-xl text-xs font-semibold transition"
            >
              Send
            </button>
          </div>
        </div>
      )}
    </div>
  );
}