function Header({ theme, onToggleTheme }) {
  const user = JSON.parse(sessionStorage.getItem("user") || "{}");

  return (
    <header className="top-header">
      <div className="header-brand">
        <h2>HarborPoint</h2>
        <span>Claims Operations Hub</span>
      </div>

      <div className="header-search">
        <span>⌕</span>
        <input
          type="text"
          placeholder="Search claims, policies..."
          aria-label="Search claims and policies"
        />
      </div>

      <div className="header-actions">
        <button
          type="button"
          className="theme-toggle-button"
          onClick={onToggleTheme}
          title={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
          aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
        >
          <span aria-hidden="true">{theme === "light" ? "☾" : "☀"}</span>
          {theme === "light" ? "Dark" : "Light"}
        </button>

        <button type="button" className="help-button" title="Help">
          ?
        </button>

        <div className="header-user">
          <div className="user-avatar">
            {(user.username || "U").charAt(0).toUpperCase()}
          </div>
          <div className="user-details">
            <strong>{user.username || "User"}</strong>
            <span>{user.role || "User"}</span>
          </div>
        </div>
      </div>
    </header>
  );
}

export default Header;
