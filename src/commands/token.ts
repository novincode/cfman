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
    .description('Manage Cloudflare API tokens for different accounts');

  // Add token subcommand
  tokenCmd
    .command('add')
    .description('Add a new API token for an account')
    .option('-n, --name <name>', 'Account name')
    .option('-t, --token <token>', 'Cloudflare API token')
    .action(async (options) => {
      await handleAddToken(options.name, options.token);
    });

  // List tokens subcommand
  tokenCmd
    .command('list')
    .alias('ls')
    .description('List all configured accounts (token values are never shown)')
    .action(async () => {
      await handleListTokens();
    });

  // Remove token subcommand
  tokenCmd
    .command('remove')
    .alias('rm')
    .description('Remove an API token for an account')
    .argument('[name]', 'Account name to remove')
    .action(async (name) => {
      await handleRemoveToken(name);
    });

  // Show config info
  tokenCmd
    .command('info')
    .description('Show configuration directory and file locations')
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
    let accountName = nameArg;
    let token = tokenArg;

    // If name not provided, prompt for it
    if (!accountName) {
      const nameAnswer = await inquirer.prompt([
        {
          type: 'input',
          name: 'accountName',
          message: 'Enter account name:',
          validate: (input: string) => {
            if (!input.trim()) {
              return 'Account name cannot be empty';
            }
            return true;
          },
        },
      ]);
      accountName = nameAnswer.accountName.trim();
    }

    // If token not provided, prompt for it
    if (!token) {
      const tokenAnswer = await inquirer.prompt([
        {
          type: 'password',
          name: 'token',
          message: 'Enter Cloudflare API token:',
          mask: '*',
          validate: (input: string) => {
            if (!input.trim()) {
              return 'Token cannot be empty';
            }
            if (input.length < 10) {
              return 'Token seems too short. Please check and try again.';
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
      const overwriteAnswer = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'overwrite',
          message: `Account "${accountName}" already exists. Overwrite?`,
          default: false,
        },
      ]);

      if (!overwriteAnswer.overwrite) {
        console.log(chalk.yellow('⚠️ Operation cancelled'));
        return;
      }
    }

    // Add the token
    await addToken(accountName!, token!);
    console.log(chalk.green(`✓ Token for account "${accountName}" has been saved`));
    
    // Show helpful next steps
    console.log();
    console.log(chalk.blue('💡 Next steps:'));
    console.log(chalk.cyan(`  • Deploy: ${chalk.bold(`cfman deploy --account ${accountName}`)}`));
    console.log(chalk.cyan(`  • List all accounts: ${chalk.bold('cfman token list')}`));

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
    const accounts = await listAccounts();
    
    if (accounts.length === 0) {
      console.log(chalk.yellow('No accounts configured yet.'));
      console.log();
      console.log(chalk.blue('To add your first account:'));
      console.log(chalk.cyan('  cfman token add --name myaccount --token your_token_here'));
      return;
    }

    console.log(chalk.blue(`📋 Configured accounts (${accounts.length}):`));
    console.log();
    
    accounts.forEach((account) => {
      console.log(`  ${chalk.green('●')} ${chalk.bold(account)}`);
    });
    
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
    const accounts = await listAccounts();
    
    if (accounts.length === 0) {
      console.log(chalk.yellow('No accounts configured to remove.'));
      return;
    }

    let accountName = nameArg;

    // If name not provided, show selection list
    if (!accountName) {
      const selectAnswer = await inquirer.prompt([
        {
          type: 'list',
          name: 'accountName',
          message: 'Select account to remove:',
          choices: accounts,
        },
      ]);
      accountName = selectAnswer.accountName;
    }

    // Validate account exists
    if (!accounts.includes(accountName!)) {
      console.error(chalk.red(`Account "${accountName}" not found.`));
      console.log();
      console.log('Available accounts:');
      accounts.forEach(account => {
        console.log(`  • ${account}`);
      });
      return;
    }

    // Confirm removal
    const confirmAnswer = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'confirm',
        message: `Are you sure you want to remove account "${accountName}"?`,
        default: false,
      },
    ]);

    if (!confirmAnswer.confirm) {
      console.log(chalk.yellow('⚠️ Operation cancelled'));
      return;
    }

    // Remove the token
    const removed = await removeToken(accountName!);
    
    if (removed) {
      console.log(chalk.green(`✓ Account "${accountName}" has been removed`));
    } else {
      console.error(chalk.red(`Failed to remove account "${accountName}"`));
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
  const configDir = getConfigDir();
  
  console.log(chalk.blue('📁 Configuration Information:'));
  console.log();
  console.log(`  Config directory: ${chalk.cyan(configDir)}`);
  console.log(`  Tokens file: ${chalk.cyan(`${configDir}/tokens.json`)}`);
  console.log();
  console.log(chalk.dim('💡 Tokens are stored with secure file permissions (600)'));
  console.log(chalk.dim('🔒 Token values are never logged or displayed'));
}
