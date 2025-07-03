import { Command } from 'commander';
import chalk from 'chalk';
import { createTokenCommand } from './commands/token';
import { createDeployCommand } from './commands/deploy';
import { hasAnyTokens, listAccounts } from './utils/config';
import { getWranglerAuthStatus, checkWranglerInstalled } from './utils/shell';

/**
 * Main CLI program
 */
async function main(): Promise<void> {
  const program = new Command();

  // Program information
  program
    .name('cfman')
    .description('🌩️ A beautiful CLI tool to manage multiple Cloudflare accounts and deploy Workers with ease')
    .version('1.0.0')
    .helpOption('-h, --help', 'Display help for command');

  // Add commands
  program.addCommand(createTokenCommand());
  program.addCommand(createDeployCommand());

  // Add a status command to show current configuration
  program
    .command('status')
    .description('Show current configuration and authentication status')
    .action(async () => {
      await showStatus();
    });

  // Add a quick setup command for new users
  program
    .command('setup')
    .description('Interactive setup for new users')
    .action(async () => {
      await runSetup();
    });

  // Custom help text
  program.on('--help', () => {
    console.log();
    console.log('Examples:');
    console.log('  $ cfman token add --name myaccount --token cf_xxx');
    console.log('  $ cfman deploy --account myaccount');
    console.log('  $ cfman deploy --account myaccount --env production');
    console.log('  $ cfman status');
    console.log();
    console.log('For more information, visit: https://github.com/novincode/cfman');
  });

  // Handle no arguments - show helpful info
  if (process.argv.length <= 2) {
    await showWelcome();
    program.help();
  }

  // Parse arguments
  program.parse();
}

/**
 * Show welcome message and current status
 */
async function showWelcome(): Promise<void> {
  console.log(chalk.bold.blue('🌩️ Welcome to cfman!'));
  console.log(chalk.dim('A beautiful tool for managing multiple Cloudflare accounts\n'));
  
  await showStatus();
  console.log();
}

/**
 * Show current configuration and status
 */
async function showStatus(): Promise<void> {
  console.log(chalk.bold('📊 Current Status:'));
  console.log();

  // Check Wrangler installation
  const wranglerInstalled = await checkWranglerInstalled();
  console.log(`  Wrangler: ${wranglerInstalled ? chalk.green('✓ Installed') : chalk.red('✗ Not found')}`);

  // Check Wrangler auth status
  const authStatus = await getWranglerAuthStatus();
  let authDisplay = '';
  switch (authStatus) {
    case 'authenticated':
      authDisplay = chalk.green('✓ Authenticated');
      break;
    case 'not-authenticated':
      authDisplay = chalk.yellow('⚠ Not authenticated');
      break;
    default:
      authDisplay = chalk.dim('? Unknown');
  }
  console.log(`  Wrangler Auth: ${authDisplay}`);

  // Check configured accounts
  const hasTokens = await hasAnyTokens();
  if (hasTokens) {
    const accounts = await listAccounts();
    console.log(`  Configured Accounts: ${chalk.green(`✓ ${accounts.length} account(s)`)}`);
    accounts.forEach(account => {
      console.log(chalk.dim(`    • ${account}`));
    });
  } else {
    console.log(`  Configured Accounts: ${chalk.yellow('⚠ None')}`);
  }

  console.log();

  // Show recommendations
  if (!wranglerInstalled) {
    console.log(chalk.yellow('💡 Recommendation: Install Wrangler first'));
    console.log(chalk.cyan('   npm install -g wrangler'));
    console.log();
  } else if (!hasTokens && authStatus !== 'authenticated') {
    console.log(chalk.yellow('💡 Recommendation: Set up authentication'));
    console.log(chalk.cyan('   cfman token add --name myaccount --token your_token'));
    console.log(chalk.dim('   or'));
    console.log(chalk.cyan('   wrangler auth login'));
    console.log();
  } else if (hasTokens || authStatus === 'authenticated') {
    console.log(chalk.green('🎉 You\'re all set! Ready to deploy:'));
    if (hasTokens) {
      const accounts = await listAccounts();
      console.log(chalk.cyan(`   cfman deploy --account ${accounts[0]}`));
    } else {
      console.log(chalk.cyan('   cfman deploy'));
    }
    console.log();
  }
}

/**
 * Interactive setup for new users
 */
async function runSetup(): Promise<void> {
  console.log(chalk.bold.blue('🔧 cfman Setup Wizard'));
  console.log();

  // Check Wrangler first
  const wranglerInstalled = await checkWranglerInstalled();
  if (!wranglerInstalled) {
    console.log(chalk.red('❌ Wrangler is not installed'));
    console.log();
    console.log('Please install Wrangler first:');
    console.log(chalk.cyan('  npm install -g wrangler'));
    console.log();
    console.log('Then run setup again:');
    console.log(chalk.cyan('  cfman setup'));
    return;
  }

  console.log(chalk.green('✓ Wrangler is installed'));

  // Check if they have tokens or auth
  const hasTokens = await hasAnyTokens();
  const authStatus = await getWranglerAuthStatus();

  if (hasTokens) {
    console.log(chalk.green('✓ You already have accounts configured'));
    const accounts = await listAccounts();
    console.log();
    console.log('Your accounts:');
    accounts.forEach(account => {
      console.log(`  • ${chalk.cyan(account)}`);
    });
    console.log();
    console.log('You can now deploy with:');
    console.log(chalk.cyan(`  cfman deploy --account ${accounts[0]}`));
    return;
  }

  if (authStatus === 'authenticated') {
    console.log(chalk.green('✓ Wrangler is already authenticated'));
    console.log();
    console.log('You can deploy using your default Wrangler auth:');
    console.log(chalk.cyan('  cfman deploy'));
    console.log();
    console.log('Or add additional accounts for multi-account support:');
    console.log(chalk.cyan('  cfman token add --name myaccount --token your_token'));
    return;
  }

  // Neither tokens nor auth
  console.log(chalk.yellow('⚠ No authentication configured'));
  console.log();
  console.log('You have two options:');
  console.log();
  console.log(chalk.blue('1. Add API tokens (recommended for multiple accounts):'));
  console.log(chalk.cyan('   cfman token add --name myaccount --token your_token'));
  console.log();
  console.log(chalk.blue('2. Use Wrangler\'s built-in auth:'));
  console.log(chalk.cyan('   wrangler auth login'));
  console.log();
  console.log('💡 API tokens are more secure and allow managing multiple accounts easily.');
}

// Handle errors gracefully
process.on('uncaughtException', (error) => {
  console.error(chalk.red('Unexpected error:'), error.message);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error(chalk.red('Unhandled rejection:'), reason);
  process.exit(1);
});

// Run the main function
main().catch((error) => {
  console.error(chalk.red('Error:'), error instanceof Error ? error.message : String(error));
  process.exit(1);
});
