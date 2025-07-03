import { Command } from 'commander';
import chalk from 'chalk';
import inquirer from 'inquirer';
import { 
  addToken, 
  removeToken, 
  listAccounts, 
  getConfigDir 
} from '../utils/config';

/**
 * Create and configure the token command with all subcommands
 */
export function createTokenCommand(): Command {
  const tokenCmd = new Command('token')
    .description('🔐 Manage Cloudflare API tokens for different accounts');

  // Add token subcommand
  tokenCmd
    .command('add')
    .description('➕ Add a new API token for an account')
    .option('-n, --name <name>', '🏷️  Account name')
    .option('-t, --token <token>', '🔑 Cloudflare API token')
    .action(async (options) => {
      await handleAddToken(options.name, options.token);
    });

  // List tokens subcommand
  tokenCmd
    .command('list')
    .alias('ls')
    .description('📋 List all configured accounts (token values are never shown)')
    .action(async () => {
      await handleListTokens();
    });

  // Remove token subcommand
  tokenCmd
    .command('remove')
    .alias('rm')
    .description('🗑️  Remove an API token for an account')
    .argument('[name]', 'Account name to remove')
    .action(async (name) => {
      await handleRemoveToken(name);
    });

  // Show config info
  tokenCmd
    .command('info')
    .description('ℹ️  Show configuration directory and file locations')
    .action(() => {
      handleConfigInfo();
    });

  return tokenCmd;
}

/**
 * Handle adding a new token
 */
async function handleAddToken(nameArg?: string, tokenArg?: string): Promise<void> {
  try {
    console.log();
    console.log(chalk.bold.blue('🔐 ') + chalk.bold.white('Add New Account Token'));
    console.log(chalk.dim('   Securely store your Cloudflare API token'));
    console.log();
    
    let accountName = nameArg;
    let token = tokenArg;

    // If name not provided, prompt for it
    if (!accountName) {
      const nameAnswer = await inquirer.prompt([
        {
          type: 'input',
          name: 'accountName',
          message: chalk.cyan('🏷️  Enter account name:'),
          validate: (input: string) => {
            if (!input.trim()) {
              return chalk.red('❌ Account name cannot be empty');
            }
            if (input.includes(' ')) {
              return chalk.yellow('⚠️  Account name should not contain spaces (use hyphens or underscores)');
            }
            return true;
          },
        },
      ]);
      accountName = nameAnswer.accountName.trim();
    }

    // If token not provided, prompt for it
    if (!token) {
      console.log();
      console.log(chalk.dim('💡 Get your API token from: ') + chalk.blue('https://dash.cloudflare.com/profile/api-tokens'));
      console.log();
      
      const tokenAnswer = await inquirer.prompt([
        {
          type: 'password',
          name: 'token',
          message: chalk.cyan('🔑 Enter Cloudflare API token:'),
          mask: '*',
          validate: (input: string) => {
            if (!input.trim()) {
              return chalk.red('❌ Token cannot be empty');
            }
            if (input.length < 10) {
              return chalk.yellow('⚠️  Token seems too short. Please check and try again.');
            }
            return true;
          },
        },
      ]);
      token = tokenAnswer.token.trim();
    }

    // Check if account already exists
    const existingAccounts = await listAccounts();
    if (existingAccounts.includes(accountName!)) {
      console.log();
      const overwriteAnswer = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'overwrite',
          message: chalk.yellow(`⚠️  Account "${accountName}" already exists. Overwrite?`),
          default: false,
        },
      ]);

      if (!overwriteAnswer.overwrite) {
        console.log(chalk.yellow('⚠️  Operation cancelled'));
        return;
      }
    }

    console.log();
    console.log(chalk.dim('🔒 Saving token securely...'));
    
    // Add the token
    await addToken(accountName!, token!);
    console.log(chalk.green(`✅ Token for account "${chalk.bold.yellow(accountName)}" has been saved securely!`));
    
    // Show helpful next steps
    console.log();
    console.log(chalk.cyan('┌─────────────────────────────────────┐'));
    console.log(chalk.cyan('│ ') + chalk.bold('� You\'re ready to go!') + chalk.cyan('               │'));
    console.log(chalk.cyan('└─────────────────────────────────────┘'));
    console.log();
    console.log(chalk.dim('💡 Try these commands:'));
    console.log(chalk.blue(`   • cfman wrangler --account ${accountName} whoami`));
    console.log(chalk.blue(`   • cfman token list`));
    console.log(chalk.blue(`   • cfman status`));

  } catch (error) {
    console.error(chalk.red('Error adding token:'), error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

/**
 * Handle listing all configured accounts
 */
async function handleListTokens(): Promise<void> {
  try {
    console.log();
    console.log(chalk.bold.blue('📋 ') + chalk.bold.white('Configured Accounts'));
    console.log(chalk.dim('   Your securely stored Cloudflare accounts'));
    console.log();
    
    const accounts = await listAccounts();
    
    if (accounts.length === 0) {
      console.log(chalk.yellow('⚠️  No accounts configured yet.'));
      console.log();
      console.log(chalk.dim('💡 Add your first account:'));
      console.log(chalk.cyan('   cfman token add --name myaccount --token your_token'));
      return;
    }

    console.log(chalk.green(`✅ Found ${accounts.length} account(s):`));
    console.log();
    
    accounts.forEach((account, index) => {
      const icon = index === 0 ? '🌟' : '🏷️ ';
      console.log(`  ${icon} ${chalk.bold.cyan(account)}`);
    });
    
    console.log();
    console.log(chalk.dim('💡 Usage examples:'));
    console.log(chalk.blue(`   cfman wrangler --account ${accounts[0]} whoami`));
    console.log(chalk.blue(`   cfman status`));
    
    console.log();
    console.log(chalk.dim('💡 Token values are securely stored and never displayed'));
    console.log(chalk.dim(`📁 Config location: ${getConfigDir()}`));

  } catch (error) {
    console.error(chalk.red('Error listing accounts:'), error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

/**
 * Handle removing a token
 */
async function handleRemoveToken(nameArg?: string): Promise<void> {
  try {
    console.log();
    console.log(chalk.bold.red('🗑️  ') + chalk.bold.white('Remove Account Token'));
    console.log(chalk.dim('   Remove a stored Cloudflare API token'));
    console.log();
    
    const accounts = await listAccounts();
    
    if (accounts.length === 0) {
      console.log(chalk.yellow('⚠️  No accounts configured to remove.'));
      console.log();
      console.log(chalk.dim('💡 Add an account first:'));
      console.log(chalk.cyan('   cfman token add --name myaccount --token your_token'));
      return;
    }

    let accountName = nameArg;

    // If name not provided, show selection list
    if (!accountName) {
      const selectAnswer = await inquirer.prompt([
        {
          type: 'list',
          name: 'accountName',
          message: chalk.cyan('🎯 Select account to remove:'),
          choices: accounts.map(account => ({
            name: `🏷️  ${account}`,
            value: account
          })),
        },
      ]);
      accountName = selectAnswer.accountName;
    }

    // Validate account exists
    if (!accounts.includes(accountName!)) {
      console.error(chalk.red(`❌ Account "${accountName}" not found.`));
      console.log();
      console.log(chalk.dim('Available accounts:'));
      accounts.forEach(account => {
        console.log(`  🏷️  ${chalk.cyan(account)}`);
      });
      return;
    }

    console.log();
    // Confirm removal
    const confirmAnswer = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'confirm',
        message: chalk.yellow(`⚠️  Are you sure you want to remove account "${chalk.bold(accountName!)}"?`),
        default: false,
      },
    ]);

    if (!confirmAnswer.confirm) {
      console.log(chalk.yellow('⚠️  Operation cancelled'));
      return;
    }

    console.log();
    console.log(chalk.dim('🗑️  Removing account...'));

    // Remove the token
    const removed = await removeToken(accountName!);
    
    if (removed) {
      console.log(chalk.green(`✅ Account "${chalk.bold.yellow(accountName!)}" has been removed successfully`));
      
      const remainingAccounts = await listAccounts();
      if (remainingAccounts.length > 0) {
        console.log();
        console.log(chalk.dim(`💡 You still have ${remainingAccounts.length} account(s) configured`));
      }
    } else {
      console.error(chalk.red(`❌ Failed to remove account "${accountName}"`));
    }

  } catch (error) {
    console.error(chalk.red('Error removing token:'), error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

/**
 * Show configuration information
 */
function handleConfigInfo(): void {
  console.log();
  console.log(chalk.bold.blue('ℹ️  ') + chalk.bold.white('Configuration Information'));
  console.log(chalk.dim('   Where your tokens are securely stored'));
  console.log();
  
  const configDir = getConfigDir();
  
  console.log(chalk.cyan('┌─────────────────────────────────────┐'));
  console.log(chalk.cyan('│ ') + chalk.bold('📁 File Locations') + chalk.cyan('                  │'));
  console.log(chalk.cyan('└─────────────────────────────────────┘'));
  console.log();
  console.log(`  ${chalk.dim('Config directory:')} ${chalk.yellow(configDir)}`);
  console.log(`  ${chalk.dim('Tokens file:')} ${chalk.yellow(`${configDir}/tokens.json`)}`);
  console.log();
  console.log(chalk.cyan('┌─────────────────────────────────────┐'));
  console.log(chalk.cyan('│ ') + chalk.bold('🔒 Security Features') + chalk.cyan('               │'));
  console.log(chalk.cyan('└─────────────────────────────────────┘'));
  console.log();
  console.log(chalk.green('  ✅ Tokens stored with secure file permissions (600)'));
  console.log(chalk.green('  ✅ Token values are never logged or displayed'));
  console.log(chalk.green('  ✅ Cross-platform secure storage'));
  console.log();
  console.log(chalk.dim('💡 Your tokens are safe and encrypted by your OS file system'));
}
