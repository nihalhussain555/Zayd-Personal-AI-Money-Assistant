import { ArrowDownLeft, ArrowUpRight, ChevronRight } from 'lucide-react'
import { Modal } from '../common/Modal.jsx'

export function AddChoiceModal({ onClose, onChoose }) {
  return <Modal title="Add to your day" onClose={onClose}>
    <p className="modal-intro">Choose the kind of transaction you want to record.</p>
    <div className="action-choice">
      <button onClick={() => onChoose('expense')}>
        <span className="choice-icon expense"><ArrowUpRight size={18}/></span>
        <span><strong>Add expense</strong><small>Record money you spent</small></span>
        <ChevronRight size={17}/>
      </button>
      <button onClick={() => onChoose('income')}>
        <span className="choice-icon income"><ArrowDownLeft size={18}/></span>
        <span><strong>Add income</strong><small>Record money you received</small></span>
        <ChevronRight size={17}/>
      </button>
    </div>
  </Modal>
}
