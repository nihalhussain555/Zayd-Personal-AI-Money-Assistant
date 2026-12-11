import { memo } from 'react'
import { Sparkles } from 'lucide-react'
import { TransactionPreview } from './TransactionPreview.jsx'

export const MessageBubble = memo(function MessageBubble({
  message, userInitial, categories, onConfirm, onCancel,
}) {
  return <div className={`chat-message ${message.role}`}>
    <span className="message-avatar">
      {message.role === 'assistant' ? <Sparkles size={14}/> : userInitial}
    </span>
    <div className="message-body">
      <div>{message.content}</div>
      {message.transaction_preview && <TransactionPreview
        preview={message.transaction_preview}
        categories={categories}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />}
    </div>
  </div>
})
