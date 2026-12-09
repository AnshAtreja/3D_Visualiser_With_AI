// Three overlapping process inks: cyan, magenta and yellow.
const Logo = () => (
  <span className="logo">
    <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="12" cy="12.5" r="8" fill="#00A0E3" style={{ mixBlendMode: 'multiply' }} />
      <circle cx="20" cy="12.5" r="8" fill="#E6007E" style={{ mixBlendMode: 'multiply' }} />
      <circle cx="16" cy="19.5" r="8" fill="#FFE500" style={{ mixBlendMode: 'multiply' }} />
    </svg>
    3D Visualizer
  </span>
)

export default Logo
