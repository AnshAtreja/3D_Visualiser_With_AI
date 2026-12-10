import { forwardRef } from 'react'

import Icon from './Icon'

const Button = forwardRef(function Button(
  {
    variant = 'secondary',
    size,
    icon,
    loading = false,
    collapse = false,
    block = false,
    className = '',
    children,
    type = 'button',
    ...props
  },
  ref,
) {
  const classes = [
    'btn',
    `btn-${variant}`,
    size === 'large' && 'btn-large',
    size === 'small' && 'btn-small',
    block && 'btn-block',
    collapse && 'btn-collapse',
    !children && 'btn-icon',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button ref={ref} type={type} className={classes} aria-busy={loading || undefined} {...props}>
      {loading ? <span className="spinner" aria-hidden="true" /> : icon && <Icon name={icon} />}
      {children && <span className="btn-label">{children}</span>}
    </button>
  )
})

export default Button
