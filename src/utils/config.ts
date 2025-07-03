import { promises as fs } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import chalk from 'chalk';

export interface TokenStore {
  [accountName: string]: string;
}

/**
 * Get the config directory path for cfman
 * Uses XDG_CONFIG_HOME on Linux/macOS, APPDATA on Windows
 */
export function getConfigDir(): string {
  const platform = process.platform;
  
  if (platform === 'win32') {
    return join(process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'cfman');
  }
  
  // Unix-like systems (Linux, macOS)
  const xdgConfigHome = process.env.XDG_CONFIG_HOME;
  if (xdgConfigHome) {
    return join(xdgConfigHome, 'cfman');
  }
  
  return join(homedir(), '.config', 'cfman');
}

/**
 * Get the path to the tokens.json file
 */
export function getTokensFilePath(): string {
  return join(getConfigDir(), 'tokens.json');
}

/**
 * Ensure the config directory exists
 */
export async function ensureConfigDir(): Promise<void> {
  const configDir = getConfigDir();
  
  try {
    await fs.access(configDir);
  } catch {
    // Directory doesn't exist, create it
    await fs.mkdir(configDir, { recursive: true });
  }
}

/**
 * Load tokens from the config file
 * Returns empty object if file doesn't exist
 */
export async function loadTokens(): Promise<TokenStore> {
  const tokensPath = getTokensFilePath();
  
  try {
    const data = await fs.readFile(tokensPath, 'utf-8');
    const tokens = JSON.parse(data) as TokenStore;
    
    // Validate structure
    if (typeof tokens !== 'object' || tokens === null || Array.isArray(tokens)) {
      throw new Error('Invalid tokens file format');
    }
    
    return tokens;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      // File doesn't exist, return empty store
      return {};
    }
    
    // File exists but has invalid format or other error
    console.error(chalk.red('Error reading tokens file:'), error instanceof Error ? error.message : String(error));
    return {};
  }
}

/**
 * Save tokens to the config file
 */
export async function saveTokens(tokens: TokenStore): Promise<void> {
  await ensureConfigDir();
  
  const tokensPath = getTokensFilePath();
  const data = JSON.stringify(tokens, null, 2);
  
  try {
    await fs.writeFile(tokensPath, data, { mode: 0o600 }); // Secure file permissions
    console.log(chalk.green('✓ Tokens saved successfully'));
  } catch (error) {
    console.error(chalk.red('Error saving tokens:'), error instanceof Error ? error.message : String(error));
    throw error;
  }
}

/**
 * Add or update a token for an account
 */
export async function addToken(accountName: string, token: string): Promise<void> {
  if (!accountName.trim()) {
    throw new Error('Account name cannot be empty');
  }
  
  if (!token.trim()) {
    throw new Error('Token cannot be empty');
  }
  
  // Basic validation for Cloudflare API token format
  if (!token.startsWith('cf_') && token.length < 10) {
    console.warn(chalk.yellow('⚠️ Warning: This doesn\'t look like a valid Cloudflare API token'));
  }
  
  const tokens = await loadTokens();
  tokens[accountName] = token;
  
  await saveTokens(tokens);
}

/**
 * Remove a token for an account
 */
export async function removeToken(accountName: string): Promise<boolean> {
  const tokens = await loadTokens();
  
  if (!(accountName in tokens)) {
    return false;
  }
  
  delete tokens[accountName];
  await saveTokens(tokens);
  return true;
}

/**
 * Get a token for an account
 */
export async function getToken(accountName: string): Promise<string | null> {
  const tokens = await loadTokens();
  return tokens[accountName] || null;
}

/**
 * List all account names (not the token values)
 */
export async function listAccounts(): Promise<string[]> {
  const tokens = await loadTokens();
  return Object.keys(tokens);
}

/**
 * Check if any tokens exist
 */
export async function hasAnyTokens(): Promise<boolean> {
  const accounts = await listAccounts();
  return accounts.length > 0;
}
