import { useEffect } from 'react'
import { useSnapshot } from 'valtio'

import { account } from '../store/account'
import Button from './Button'

// A short confirmation or error at the top of the screen.
const Toast = () => {
  const { message } = useSnapshot(account)

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => (account.message = null), message.tone === 'error' ? 9000 : 5000)
    return () => clearTimeout(timer)
  }, [message])

  if (!message) return null
  return (
    <div className={`toast${message.tone === 'error' ? ' toast-error' : ''}`} role={message.tone === 'error' ? 'alert' : 'status'}>
      <span>{message.text}</span>
      <Button variant="ghost" icon="close" aria-label="Dismiss" onClick={() => (account.message = null)} />
    </div>
  )
}

export default Toast
