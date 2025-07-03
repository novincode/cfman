# 🌩️ cfman

> A beautiful CLI tool to manage multiple Cloudflare accounts and deploy Workers with ease

[![NPM version](https://img.shields.io/npm/v/cfman.svg)](https://www.npmjs.com/package/cfman)
[![License](https://img.shields.io/npm/l/cfman.svg)](https://github.com/novincode/cfman/blob/main/LICENSE)

## ✨ Features

- 🔐 **Secure Token Management** - Store multiple Cloudflare API tokens safely
- 🚀 **One-Command Deployment** - Deploy to any account with a single command
- 🎨 **Beautiful CLI** - Colorful, intuitive interface with helpful prompts
- 🔄 **Wrangler Integration** - Seamlessly wraps Wrangler with proper authentication
- 🛡️ **Type-Safe** - Built with TypeScript for reliability
- ⚡ **Fast & Lightweight** - Single bundled executable

## 🚀 Quick Start

### Installation

```bash
# Global installation
npm install -g cfman

# Or use with npx (no installation needed)
npx cfman --help
```

### Setup Your First Account

```bash
# Add your first Cloudflare account
cfman token add --name production --token your_cf_token_here

# Check status
cfman status

# Deploy your Worker
cfman deploy --account production
```

## 📚 Usage

### Token Management

```bash
# Add a new account token
cfman token add --name staging --token cf_abc123...

# List all configured accounts (tokens never shown)
cfman token list

# Remove an account
cfman token remove staging

# Show config file locations
cfman token info
```

### Deployment

```bash
# Deploy using a specific account
cfman deploy --account production

# Deploy to a specific environment
cfman deploy --account staging --env development

# Deploy with extra Wrangler options
cfman deploy --account production --minify --compatibility-date 2024-01-01

# Dry run (see what would be executed)
cfman deploy --account production --dry-run
```

### Status & Setup

```bash
# Check current configuration
cfman status

# Interactive setup wizard for new users
cfman setup
```

## 🔧 Configuration

### Token Storage

Tokens are securely stored in your system's config directory:
- **macOS/Linux**: `~/.config/cfman/tokens.json`
- **Windows**: `%APPDATA%/cfman/tokens.json`

File permissions are set to `600` (owner read/write only) for security.

### Wrangler Integration

cfman works alongside Wrangler and can use either:
1. **API Tokens** (recommended) - Managed by cfman for multi-account support
2. **Wrangler Auth** - Falls back to `wrangler auth login` when no tokens configured

## 🎯 Why cfman?

**Before cfman:**
```bash
# Switch between accounts manually
export CLOUDFLARE_API_TOKEN=cf_token_for_client_a
wrangler deploy --env production

export CLOUDFLARE_API_TOKEN=cf_token_for_client_b  
wrangler deploy --env staging
```

**With cfman:**
```bash
# Clean, simple, safe
cfman deploy --account client-a --env production
cfman deploy --account client-b --env staging
```

## 🛠️ Development

### Prerequisites

- Node.js 18+ 
- pnpm (recommended) or npm

### Setup

```bash
# Clone the repository
git clone https://github.com/novincode/cfman.git
cd cfman

# Install dependencies
pnpm install

# Build the project
pnpm build

# Test locally
./dist/index.js --help
```

### Build & Release

```bash
# Build for production
pnpm build

# Run in development mode with auto-reload
pnpm dev

# Publish to npm
npm publish
```

## 🔒 Security

- API tokens are stored locally with secure file permissions (600)
- Tokens are never logged, printed, or transmitted
- Each account's token is isolated and encrypted at rest by the OS
- Compatible with existing Wrangler authentication methods

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the project
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

MIT © [Shayan Moradi](https://github.com/novincode)

## 🙏 Acknowledgments

- Built on top of [Wrangler](https://github.com/cloudflare/workers-sdk) - the official Cloudflare Workers CLI
- Inspired by the need for better multi-account management in modern development workflows

---

<p align="center">
  <a href="https://github.com/novincode/cfman">⭐ Star on GitHub</a> •
  <a href="https://www.npmjs.com/package/cfman">📦 View on NPM</a> •
  <a href="https://github.com/novincode/cfman/issues">🐛 Report Bug</a> •
  <a href="https://github.com/novincode/cfman/discussions">💬 Discussions</a>
</p>
