'use client';

import { useState, useEffect } from 'react';

export default function Dashboard() {
  const [systemPrompt, setSystemPrompt] = useState('');
  const [ragContext, setRagContext] = useState('');
  const [initialMessage, setInitialMessage] = useState('');
  const [testPhone, setTestPhone] = useState('');
  const [temperature, setTemperature] = useState(0.7);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'bot'; text: string }[]>([]);
  const [simulatorInput, setSimulatorInput] = useState('');
  const [simulating, setSimulating] = useState(false);
  const [lastFullPrompt, setLastFullPrompt] = useState('');

  // Live session state
  const [liveSession, setLiveSession] = useState<any>(null);

  useEffect(() => {
    fetchConfig();
  }, []);

  // Polling for live session state
  useEffect(() => {
    if (!testPhone) return;

    const fetchSession = async () => {
      try {
        const res = await fetch(`/api/session?phone=${testPhone}`);
        if (res.ok) {
          const data = await res.json();
          setLiveSession(data);
        }
      } catch (err) {
        console.error('Failed to fetch live session', err);
      }
    };

    // Initial fetch
    fetchSession();

    // Poll every 3 seconds
    const intervalId = setInterval(fetchSession, 3000);
    return () => clearInterval(intervalId);
  }, [testPhone]);

  const fetchConfig = async () => {
    try {
      const res = await fetch('/api/config');
      const data = await res.json();
      setSystemPrompt(data.systemPrompt || '');
      setRagContext(data.ragContext || '');
      setInitialMessage(data.initialMessage || '');
      setTestPhone(data.testPhone || '');
      setTemperature(data.temperature || 0.7);
    } catch (error) {
      console.error('Failed to fetch config:', error);
      setMessage({ type: 'error', text: 'Failed to load configuration.' });
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage({ type: '', text: '' });
    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ systemPrompt, ragContext, initialMessage, testPhone, temperature }),
      });
      if (res.ok) {
        setMessage({ type: 'success', text: 'Settings saved successfully!' });
      } else {
        throw new Error('Failed to save');
      }
    } catch (error) {
      console.error('Save error:', error);
      setMessage({ type: 'error', text: 'Failed to save settings.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (!testPhone) {
      setMessage({ type: 'error', text: 'Please provide a test phone number first.' });
      return;
    }
    
    // Auto-save first
    await handleSave();

    setSendingTest(true);
    try {
      const res = await fetch('/api/test-send', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setMessage({ type: 'success', text: 'Test message sent successfully!' });
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to send test message.' });
      }
    } catch (error) {
      console.error('Test send error:', error);
      setMessage({ type: 'error', text: 'An unexpected error occurred while sending.' });
    } finally {
      setSendingTest(false);
    }
  };

  const handleSimulate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!simulatorInput.trim() || simulating) return;

    const userMsg = simulatorInput.trim();
    setSimulatorInput('');
    setChatHistory(prev => [...prev, { role: 'user', text: userMsg }]);
    setSimulating(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          message: userMsg,
          history: chatHistory 
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setChatHistory(prev => [...prev, { role: 'bot', text: data.text }]);
        if (data.prompt) setLastFullPrompt(data.prompt);
      } else {
        setChatHistory(prev => [...prev, { role: 'bot', text: 'Error: Failed to get response.' }]);
      }
    } catch (error) {
      console.error('Simulation error:', error);
      setChatHistory(prev => [...prev, { role: 'bot', text: 'An error occurred during simulation.' }]);
    } finally {
      setSimulating(false);
    }
  };

  // Helper renderer for slots
  const clearSlots = async (keys: string[]) => {
    if (!testPhone) return;
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: testPhone, keys })
      });
      if (res.ok) {
        // Optimistic update
        setLiveSession((prev: any) => {
          if (!prev) return prev;
          const updated = { ...prev };
          keys.forEach(k => updated[k] = null);
          return updated;
        });
      }
    } catch(err) {
      console.error('Failed to clear slots', err);
    }
  };

  const deleteFullSession = async () => {
    if (!testPhone) return;
    try {
      const res = await fetch(`/api/session?phone=${encodeURIComponent(testPhone)}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setLiveSession(null);
        setMessage({ type: 'success', text: 'Sesión eliminada completamente.' });
      }
    } catch (err) {
      console.error('Failed to delete session', err);
      setMessage({ type: 'error', text: 'Error al eliminar la sesión.' });
    }
  };

  const wipeAllSessions = async () => {
    try {
      const res = await fetch('/api/session', { method: 'DELETE' });
      if (res.ok) {
        setLiveSession(null);
        setMessage({ type: 'success', text: 'TODAS las sesiones han sido borradas.' });
      }
    } catch (err) {
      console.error('Failed to wipe all sessions', err);
      setMessage({ type: 'error', text: 'Error al borrar todas las sesiones.' });
    }
  };

  const renderSlotItem = (label: string, key: string) => {
    let value = liveSession ? liveSession[key] : null;
    let isFilled = value !== null && value !== undefined && value !== 'Unknown' && value !== '';
    
    if (typeof value === 'boolean') {
      value = value ? 'Sí' : 'No';
      isFilled = true; // explicitly resolved to false/true
    }
    
    return (
      <div className="flex justify-between items-center py-2 border-b border-gray-50 last:border-0 group" key={key}>
        <span className="text-xs font-semibold text-gray-500">{label}</span>
        {isFilled ? (
          <div className="flex items-center space-x-1 animate-in fade-in zoom-in duration-300">
            <span className="text-xs font-bold text-green-700 bg-green-100 px-2 py-0.5 rounded-md truncate max-w-[130px]">
              {String(value)}
            </span>
            <button 
              onClick={() => clearSlots([key])}
              className="opacity-40 hover:opacity-100 p-1 text-red-400 hover:text-red-600 hover:bg-red-50 rounded transition-all"
              title="Borrar este dato"
            >
               <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
            <svg className="w-3.5 h-3.5 text-green-500 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"/>
            </svg>
          </div>
        ) : (
          <div className="flex items-center space-x-1.5 text-gray-300">
            <span className="text-xs italic">—</span>
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-8">
        
        {/* Header Ribbon */}
        <div className="bg-white rounded-2xl shadow-xl overflow-hidden border border-gray-100 italic flex items-center justify-between p-8 bg-gradient-to-r from-indigo-700 to-violet-800 text-white">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">WhatsApp AI Chatbot Dashboard</h1>
            <p className="mt-2 text-indigo-100 text-lg font-light">Configure personality, knowledge, and automated messaging.</p>
          </div>
          <div className="hidden md:block">
            <div className="h-16 w-16 bg-white/20 rounded-full flex items-center justify-center backdrop-blur-sm">
              <svg className="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
              </svg>
            </div>
          </div>
        </div>

        {message.text && (
          <div className={`p-4 rounded-xl flex items-center shadow-sm space-x-3 animate-in fade-in slide-in-from-top-4 duration-300 ${
            message.type === 'success' ? 'bg-green-50 border border-green-200 text-green-800' : 'bg-red-50 border border-red-200 text-red-800'
          }`}>
            {message.type === 'success' ? (
               <svg className="h-5 w-5 text-green-400" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
              </svg>
            ) : (
                <svg className="h-5 w-5 text-red-400" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
            )}
            <span className="font-semibold">{message.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          {/* Main Config Column */}
          <div className="lg:col-span-2 space-y-8">
            <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 space-y-6">
              <h2 className="text-xl font-bold text-gray-900 flex items-center">
                <span className="bg-indigo-100 text-indigo-700 p-2 rounded-lg mr-3">
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                  </svg>
                </span>
                Core Intelligence
              </h2>
              
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">System Prompt</label>
                <textarea
                  rows={6}
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  className="w-full rounded-xl border-gray-200 shadow-sm focus:ring-indigo-500 focus:border-indigo-500 p-4 border transition-all"
                  placeholder="Define the AI personality..."
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Knowledge Base (RAG)</label>
                <textarea
                  rows={8}
                  value={ragContext}
                  onChange={(e) => setRagContext(e.target.value)}
                  className="w-full rounded-xl border-gray-200 shadow-sm focus:ring-indigo-500 focus:border-indigo-500 p-4 border transition-all"
                  placeholder="Add context or documents here..."
                />
              </div>

              {/* Chat Simulator Section */}
              <div className="pt-6 border-t border-gray-100">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-bold text-gray-800">Chat Simulator</h3>
                  <button 
                    onClick={() => setChatHistory([])}
                    className="text-xs text-gray-400 hover:text-indigo-600 font-medium transition-colors"
                  >
                    Clear History
                  </button>
                </div>
                
                <div className="bg-slate-50 rounded-2xl p-4 h-[400px] overflow-y-auto mb-4 border border-slate-100 space-y-4">
                  {chatHistory.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-slate-400 text-sm italic">
                      No messages yet. Start a conversation below to test the AI.
                    </div>
                  ) : (
                    chatHistory.map((msg, i) => (
                      <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm shadow-sm ${
                          msg.role === 'user' 
                            ? 'bg-indigo-600 text-white rounded-tr-none' 
                            : 'bg-white text-gray-700 border border-gray-100 rounded-tl-none'
                        }`}>
                          <p className="whitespace-pre-wrap">{msg.text}</p>
                        </div>
                      </div>
                    ))
                  )}
                  {simulating && (
                    <div className="flex justify-start">
                      <div className="bg-white border border-gray-100 rounded-2xl rounded-tl-none px-4 py-3 shadow-sm">
                        <div className="flex space-x-1">
                          <div className="h-1.5 w-1.5 bg-indigo-400 rounded-full animate-bounce"></div>
                          <div className="h-1.5 w-1.5 bg-indigo-400 rounded-full animate-bounce delay-75"></div>
                          <div className="h-1.5 w-1.5 bg-indigo-400 rounded-full animate-bounce delay-150"></div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <form onSubmit={handleSimulate} className="relative group">
                  <input
                    type="text"
                    value={simulatorInput}
                    onChange={(e) => setSimulatorInput(e.target.value)}
                    placeholder="Escribe un mensaje para probar el chatbot..."
                    className="w-full bg-white rounded-2xl border-2 border-gray-100 p-5 pr-16 shadow-lg focus:border-indigo-500 focus:ring-0 transition-all outline-none"
                    disabled={simulating}
                  />
                  <button
                    type="submit"
                    disabled={simulating || !simulatorInput.trim()}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-3 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 transition-all disabled:opacity-50 disabled:bg-gray-300 shadow-md"
                  >
                    <svg className="h-5 w-5 transform rotate-90" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                    </svg>
                  </button>
                </form>
              </div>
            </div>

            {/* PROMPT DEBUGGER CARD */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden mt-8">
              <div className="p-4 border-b border-slate-800 bg-slate-900/50 flex justify-between items-center">
                <h3 className="text-sm font-bold text-cyan-400 uppercase tracking-widest flex items-center">
                  <svg className="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                  </svg>
                  Consola de Prompt (IA Debugger)
                </h3>
              </div>
              <div className="relative">
                <textarea
                  readOnly
                  rows={12}
                  value={lastFullPrompt || "// Esperando interacción..."}
                  className="w-full bg-slate-950 text-cyan-400 font-mono text-[11px] p-6 border-0 resize-none outline-none"
                />
              </div>
            </div>
          </div>

          {/* SIDEBAR: Outreach & Settings */}
          <div className="lg:col-span-1 space-y-8">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-6">
              <h2 className="text-xl font-bold text-gray-900 flex items-center">
                <span className="bg-violet-100 text-violet-700 p-2 rounded-lg mr-3">
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                  </svg>
                </span>
                Manual Outreach
              </h2>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Initial Message</label>
                <textarea
                  rows={4}
                  value={initialMessage}
                  onChange={(e) => setInitialMessage(e.target.value)}
                  className="w-full rounded-xl border-gray-200 shadow-sm focus:ring-indigo-500 focus:border-indigo-500 p-3 text-sm border transition-all"
                  placeholder="The first message to send..."
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Test Phone Number</label>
                <input
                  type="text"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  className="w-full rounded-xl border-gray-200 shadow-sm focus:ring-indigo-500 focus:border-indigo-500 p-3 text-sm border transition-all"
                  placeholder="e.g. +1234567890"
                />
              </div>

              <div className="pt-2 space-y-3">
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="w-full py-3 px-4 rounded-xl shadow-md text-white text-sm font-bold bg-indigo-600 hover:bg-indigo-700 transition-all disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Configuration'}
                </button>

                <button
                  onClick={handleSendTest}
                  disabled={sendingTest || !testPhone}
                  className="w-full py-3 px-4 rounded-xl border-2 border-indigo-600 text-indigo-600 text-sm font-bold hover:bg-indigo-50 hover:shadow-md transition-all disabled:opacity-30 flex items-center justify-center space-x-2"
                >
                  {sendingTest ? (
                    <div className="animate-spin h-4 w-4 border-b-2 border-indigo-600 rounded-full"></div>
                  ) : (
                    <>
                      <span>Send Welcome Message</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="bg-indigo-50 p-6 rounded-2xl border border-indigo-100">
              <h3 className="text-sm font-bold text-indigo-900 uppercase tracking-wider mb-4">API Settings</h3>
              <div className="mb-4">
                <div className="flex justify-between items-center mb-2">
                  <label htmlFor="temperature" className="text-sm font-medium text-indigo-900">
                    Creativity: {temperature}
                  </label>
                  <span className="text-xs text-indigo-600 font-medium">
                    {temperature > 0.5 ? 'Creative' : 'Strict'}
                  </span>
                </div>
                <input
                  type="range"
                  id="temperature"
                  min="0"
                  max="1"
                  step="0.1"
                  value={temperature}
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                  className="w-full h-2 bg-indigo-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
              </div>
              <div className="flex items-center justify-between pt-4 border-t border-indigo-200/50">
                <div className="flex flex-col space-y-3 w-full">
                  <div className="flex items-center space-x-2">
                    <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse"></div>
                    <span className="text-xs text-indigo-700 font-bold">Wasender API Ready</span>
                  </div>
                  <button 
                    onClick={() => {
                      if (confirm('¿ESTÁS SEGURO? Esto borrará ABSOLUTAMENTE TODAS las sesiones de todos los usuarios en sessions.json.')) {
                        wipeAllSessions();
                      }
                    }}
                    className="w-full py-2 px-3 rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 text-[10px] font-bold uppercase tracking-wider transition-all"
                  >
                    Borrar base de datos de sesiones
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* X-RAY / LIVE SLOTS SIDEBAR */}
          <div className="lg:col-span-1">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden sticky top-8">
              <div className="p-5 border-b border-slate-800 bg-slate-900 flex justify-between items-center relative overflow-hidden">
                <div className="relative z-10 flex items-center space-x-2">
                  <div className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
                  </div>
                  <h2 className="text-white font-bold text-sm uppercase tracking-widest">Rayos X (IA)</h2>
                </div>
                
                {/* Visual scanline effect */}
                <div className="absolute inset-0 bg-gradient-to-b from-transparent via-cyan-500/10 to-transparent w-full h-[200%] animate-[scan_4s_ease-in-out_infinite] -translate-y-1/2 pointer-events-none"></div>
              </div>
              
              <div className="bg-white p-5 max-h-[700px] overflow-y-auto space-y-1">
                <p className="text-xs text-slate-400 mb-4 font-medium italic block leading-relaxed">
                  Observando memoria de <strong className="text-indigo-600">{testPhone || 'Ninguno'}</strong>. Los campos se encenderán cuando la IA logre extraer el dato del chat.
                </p>

                {renderSlotItem('Nombre', 'name')}
                {renderSlotItem('Teléfono', 'phone')}
                {renderSlotItem('Estado Trabajo', 'work_status')}
                {renderSlotItem('Depende Licencia', 'needs_license_for_work')}
                {renderSlotItem('Tasa', 'rate')}
                {renderSlotItem('Ciudad', 'city')}
                {renderSlotItem('Ciudad Real', 'city_real')}
                {renderSlotItem('Fech. Citación', 'citation_date')}
                {renderSlotItem('Hora Citación', 'citation_time')}
                {renderSlotItem('Fech. Contacto', 'contact_date_time')}
                {renderSlotItem('Antecedentes', 'priors')}
                {renderSlotItem('Det. Antecedentes', 'priors_details')}
                {renderSlotItem('Preocupaciones', 'concerns')}
                {renderSlotItem('Preoc. Principal', 'main_concern')}
                {renderSlotItem('Preoc. Índice', 'currentConcernIndex')}
                {renderSlotItem('Precio Calc.', 'calculated_price')}
                {renderSlotItem('Cuota Elegida', 'chosen_quota')}
                {renderSlotItem('Dependientes', 'dependents')}
                {renderSlotItem('Ingresos', 'income_data')}
                {renderSlotItem('Tiene Citación', 'has_citation')}
                
                <div className="pt-4 border-t border-gray-100 mt-4">
                  <button 
                    onClick={() => {
                      if (confirm('¿Eliminar esta sesión completamente del sistema? Se borrará todo rastro en el fichero sessions.json.')) {
                        deleteFullSession();
                      }
                    }}
                    disabled={!testPhone}
                    className="w-full py-2 px-4 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700 font-semibold text-xs transition-colors flex justify-center items-center space-x-2 disabled:opacity-50"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                    <span>Limpiar Todos (Amnesia)</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
