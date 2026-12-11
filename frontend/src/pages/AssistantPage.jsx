import { useEffect, useState } from 'react'
import { ArrowUpRight, MessageCircle, Plus, Send, Shield, Sparkles } from 'lucide-react'
import { assistantApi } from '../services/api.js'
import { useAppData } from '../context/AppDataContext.jsx'
import { PageIntro } from '../components/common/PageIntro.jsx'
import { MessageBubble } from '../components/assistant/MessageBubble.jsx'
import { SUGGESTED_PROMPTS } from '../constants/index.js'
import { errorText } from '../utils/errors.js'

export default function AssistantPage() {
  const { user, categories, setToast, reload } = useAppData()
  const [threads, setThreads] = useState([])
  const [activeId, setActiveId] = useState('')
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    assistantApi.conversations({ signal: controller.signal })
      .then(items => {
        if (!active) return
        setThreads(items)
        if (items.length) setActiveId(items[0].id)
      })
      .catch(requestError => { if (active) setError(errorText(requestError, 'Could not load conversation history.')) })
    return () => { active = false; controller.abort() }
  }, [user.id])

  useEffect(() => {
    if (!activeId) { setMessages([]); return undefined }
    const controller = new AbortController()
    let active = true
    assistantApi.messages(activeId, { signal: controller.signal })
      .then(items => { if (active) setMessages(items) })
      .catch(requestError => { if (active) setError(errorText(requestError, 'Could not load this conversation.')) })
    return () => { active = false; controller.abort() }
  }, [activeId])

  const newConversation = async () => {
    setError('')
    try {
      const conversation = await assistantApi.createConversation()
      setThreads(current => [conversation, ...current])
      setActiveId(conversation.id)
      setMessages([])
    } catch (requestError) {
      setError(errorText(requestError, 'Could not start a conversation.'))
    }
  }

  const send = async text => {
    const message = (text || input).trim()
    if (!message || busy) return
    setInput('')
    setBusy(true)
    setError('')
    try {
      let id = activeId
      if (!id) {
        const conversation = await assistantApi.createConversation()
        id = conversation.id
        setActiveId(id)
        setThreads(current => [conversation, ...current])
      }
      const response = await assistantApi.sendMessage(id, { message })
      setMessages(current => [...current, response.user_message, response.assistant_message])
      setThreads(await assistantApi.conversations())
    } catch (requestError) {
      setError(`${errorText(requestError, 'Could not connect to Zayd AI.')} No transaction was created.`)
    } finally {
      setBusy(false)
    }
  }

  const confirmPreview = async preview => {
    try {
      const response = await assistantApi.confirm(activeId, preview.preview_id)
      setMessages(current => current.map(item => item.transaction_preview?.preview_id === preview.preview_id
        ? { ...item, transaction_preview: response.preview }
        : item))
      setToast('Transaction confirmed and saved.')
      await reload()
    } catch (requestError) {
      setToast(errorText(requestError, 'Could not confirm the transaction.'), 'error')
    }
  }

  const cancelPreview = async preview => {
    try {
      const response = await assistantApi.cancel(activeId, preview.preview_id)
      setMessages(current => current.map(item => item.transaction_preview?.preview_id === preview.preview_id
        ? { ...item, transaction_preview: response.preview }
        : item))
      setToast('Transaction preview cancelled. No transaction was created.')
    } catch (requestError) {
      setToast(errorText(requestError, 'Could not cancel this preview.'), 'error')
    }
  }

  const userInitial = (user.name || 'Z').slice(0, 1).toUpperCase()

  return <div className="page-stack">
    <PageIntro
      eyebrow="YOUR MONEY, IN A CONVERSATION"
      title="Talk it through with Zayd."
      description="Ask questions about your money or describe a transaction in plain language."
    />
    <div className="assistant-layout">
      <aside className="conversation-sidebar">
        <button className="primary-button full-button" onClick={newConversation}><Plus size={16}/> New conversation</button>
        <div className="conversation-label">RECENT</div>
        {threads.length ? threads.map(thread => <button
          key={thread.id}
          className={`conversation-link ${activeId === thread.id ? 'selected' : ''}`}
          onClick={() => { setActiveId(thread.id); setError('') }}
        >
          <MessageCircle size={15}/><span>{thread.title}</span>
        </button>) : <p className="conversation-empty">Your conversations will appear here.</p>}
      </aside>
      <section className="chat-panel">
        <header className="chat-header">
          <span className="assistant-avatar"><Sparkles size={18}/></span>
          <div><strong>Zayd</strong><span><i/> Personal money assistant</span></div>
          <span className="local-history">Private account history</span>
        </header>
        <div className="chat-scroll">
          {!messages.length ? <div className="chat-welcome">
            <span className="assistant-avatar large"><Sparkles size={23}/></span>
            <h2>What would you like to understand?</h2>
            <p>Ask a question about your finances or tell me about an income or expense.</p>
            <div className="suggested-prompts">
              {SUGGESTED_PROMPTS.map(prompt => <button key={prompt} onClick={() => send(prompt)} disabled={busy}>
                {prompt}<ArrowUpRight size={14}/>
              </button>)}
            </div>
            <div className="backend-note"><Shield size={14}/> Transaction previews are never saved until you confirm them. Account questions use confirmed transaction data.</div>
          </div> : messages.map(message => <MessageBubble
            key={message.id}
            message={message}
            userInitial={userInitial}
            categories={categories}
            onConfirm={confirmPreview}
            onCancel={cancelPreview}
          />)}
          {busy && <div className="chat-message assistant">
            <span className="message-avatar"><Sparkles size={14}/></span>
            <div className="typing-indicator"><i/><i/><i/></div>
          </div>}
        </div>
        {error && <div className="error-message chat-error" role="alert">{error}</div>}
        <form className="chat-composer" onSubmit={event => { event.preventDefault(); send() }}>
          <textarea
            rows="1"
            value={input}
            onChange={event => setInput(event.target.value)}
            onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send() } }}
            placeholder="Message Zayd…"
            aria-label="Message Zayd"
          />
          <button className="send-button" disabled={busy || !input.trim()} aria-label="Send message"><Send size={17}/></button>
          <span>Enter to send · Shift + Enter for a new line</span>
        </form>
      </section>
    </div>
  </div>
}
