import { Command } from 'commander';
import chalk from 'chalk';
import { createTokenCommand } from './commands/token';
import { hasAnyTokens, listAccounts, getToken } from './utils/config';
import { getWranglerAuthStatus, checkWranglerInstalled, getWranglerCommand } from './utils/shell';

/**
 * Main CLI program
 */
async function main(): Promise<void> {
  const program = new Command();

  // Program information
  program
    .name('cfman')
    .description('🌩️ A beautiful CLI tool to manage multiple Cloudflare accounts and deploy Workers/Pages with ease')
    .version('0.3.0')
    .helpOption('-h, --help', '🆘 Display help for command');

  // Add commands
  program.addCommand(createTokenCommand());
  
  // Add Wrangler passthrough command
  program
    .command('wrangler')
    .description('⚡ Run any Wrangler command with cfman account management')
    .option('-a, --account <name>', '🏷️  Account name to use')
    .allowUnknownOption(true)
    .allowExcessArguments(true)
    .action(async (options, command) => {
      const args = command.args || [];
      await handleWranglerPassthrough(options.account, args);
    });

  // Add a status command to show current configuration
  program
    .command('status')
    .description('📊 Show current configuration and authentication status')
    .action(async () => {
      await showStatus();
    });

  // Add a quick setup command for new users
  program
    .command('setup')
    .description('🚀 Interactive setup wizard for new users')
    .action(async () => {
      await runSetup();
    });

  // Custom help text
  program.on('--help', () => {
    console.log();
    console.log(chalk.bold.cyan('🌟 Examples:'));
    console.log(chalk.dim('  Token Management:'));
    console.log(chalk.green('    $ cfman token add --name production --token cf_xxx'));
    console.log(chalk.green('    $ cfman token list'));
    console.log();
    console.log(chalk.dim('  Universal Wrangler Commands:'));
    console.log(chalk.blue('    $ cfman wrangler --account production whoami'));
    console.log(chalk.blue('    $ cfman wrangler --account staging pages deploy out'));
    console.log(chalk.blue('    $ cfman wrangler --account production d1 list'));
    console.log();
    console.log(chalk.dim('  Configuration & Setup:'));
    console.log(chalk.yellow('    $ cfman status'));
    console.log(chalk.yellow('    $ cfman setup'));
    console.log();
    console.log(chalk.bold.magenta('🔗 Learn more: https://github.com/novincode/cfman'));
    console.log(chalk.dim('💡 Pro tip: Use') + chalk.cyan(' cfman setup ') + chalk.dim('if you\'re new to cfman!'));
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
 * Handle general Wrangler command passthrough
 */
async function handleWranglerPassthrough(accountArg?: string, args: string[] = []): Promise<void> {
  try {
    // Check if Wrangler is available (directly or via npx)
    const wranglerAvailable = await checkWranglerInstalled();
    if (!wranglerAvailable) {
      console.error(chalk.red('❌ Wrangler is not available'));
      console.log();
      console.log(chalk.yellow('💡 Please ensure you have Node.js installed, then try:'));
      console.log(chalk.cyan('   npm install -g wrangler'));
      console.log(chalk.dim('   or cfman will automatically use npx wrangler'));
      process.exit(1);
    }

    let accountName = accountArg;
    let token: string | null = null;

    // If account specified, get the token
    if (accountName) {
      token = await getToken(accountName);
      if (!token) {
        console.error(chalk.red(`❌ No token found for account "${accountName}"`));
        console.log();
        console.log('Available accounts:');
        const accounts = await listAccounts();
        accounts.forEach(account => {
          console.log(`  • ${account}`);
        });
        console.log();
        console.log(chalk.blue('To add this account:'));
        console.log(chalk.cyan(`  cfman token add --name ${accountName} --token your_token`));
        process.exit(1);
      }
      
      console.log(chalk.blue(`🔧 Using account: ${chalk.bold.yellow(accountName)}`));
    } else {
      // Check if any tokens exist and prompt if multiple
      const hasTokens = await hasAnyTokens();
      if (hasTokens) {
        const accounts = await listAccounts();
        if (accounts.length === 1) {
          accountName = accounts[0];
          token = await getToken(accountName);
          console.log(chalk.blue(`🔧 Using account: ${chalk.bold.yellow(accountName)}`));
        } else if (accounts.length > 1) {
          console.log(chalk.yellow('💡 Multiple accounts available. Specify one with --account'));
          accounts.forEach(account => {
            console.log(`  • ${account}`);
          });
          console.log();
          console.log(chalk.dim('   Example: ') + chalk.cyan(`cfman wrangler --account ${accounts[0]} ${args.join(' ')}`));
          process.exit(1);
        }
      }
    }

    // Execute the Wrangler command
    const { execa } = await import('execa');
    const { cmd, args: wranglerArgs } = await getWranglerCommand();
    
    const fullCommand = [...wranglerArgs, ...args];
    console.log(chalk.blue(`⚡ Running: ${cmd} ${fullCommand.join(' ')}`));
    console.log();
    
    try {
      const env: Record<string, string | undefined> = { ...process.env };
      if (token) {
        env.CLOUDFLARE_API_TOKEN = token;
      }
      
      await execa(cmd, fullCommand, {
        stdio: 'inherit',
        env,
        timeout: 300000, // 5 minutes
      });
      
      console.log(chalk.green('\n✅ Command completed successfully'));
    } catch (error) {
      console.error(chalk.red('❌ Command failed'));
      process.exit(1);
    }

  } catch (error) {
    console.error(chalk.red('Error:'), error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

/**
 * Show welcome message and current status
 */
async function showWelcome(): Promise<void> {
  console.log();
  console.log(chalk.bold.blue('  🌩️ ') + chalk.bold.white('Welcome to ') + chalk.bold.blue('cfman') + chalk.bold.white('!'));
  console.log(chalk.dim('     A beautiful tool for managing multiple Cloudflare accounts'));
  console.log();
  console.log(chalk.yellow('  ┌─────────────────────────────────────────────┐'));
  console.log(chalk.yellow('  │ ') + chalk.bold('✨ Multi-account Cloudflare management') + chalk.yellow('  │'));
  console.log(chalk.yellow('  │ ') + chalk.bold('🔒 Secure token storage') + chalk.yellow('                │'));
  console.log(chalk.yellow('  │ ') + chalk.bold('⚡ Universal Wrangler overlay') + chalk.yellow('          │'));
  console.log(chalk.yellow('  └─────────────────────────────────────────────┘'));
  console.log();
  
  await showStatus();
  console.log();
}

/**
 * Show current configuration and status
 */
async function showStatus(): Promise<void> {
  console.log(chalk.bold.cyan('📊 Current Status:'));
  console.log();

  // Check Wrangler installation
  const wranglerInstalled = await checkWranglerInstalled();
  const wranglerStatus = wranglerInstalled 
    ? chalk.green('✅ Available') 
    : chalk.red('❌ Not found');
  console.log(`  ${chalk.bold('Wrangler CLI:')} ${wranglerStatus}`);

  // Check Wrangler auth status
  const authStatus = await getWranglerAuthStatus();
  let authDisplay = '';
  switch (authStatus) {
    case 'authenticated':
      authDisplay = chalk.green('✅ Authenticated');
      break;
    case 'not-authenticated':
      authDisplay = chalk.yellow('⚠️  Not authenticated');
      break;
    default:
      authDisplay = chalk.dim('❓ Unknown');
  }
  console.log(`  ${chalk.bold('Wrangler Auth:')} ${authDisplay}`);

  // Check configured accounts
  const hasTokens = await hasAnyTokens();
  if (hasTokens) {
    const accounts = await listAccounts();
    console.log(`  ${chalk.bold('Configured Accounts:')} ${chalk.green(`✅ ${accounts.length} account(s)`)}`);
    accounts.forEach(account => {
      console.log(chalk.dim(`    🏷️  ${account}`));
    });
  } else {
    console.log(`  ${chalk.bold('Configured Accounts:')} ${chalk.yellow('⚠️  None')}`);
  }

  console.log();

  // Show recommendations with better formatting
  if (!wranglerInstalled) {
    console.log(chalk.yellow('💡 ') + chalk.bold('Next Step: Install Wrangler (or use npx)'));
    console.log(chalk.dim('   Recommended: ') + chalk.cyan('npm install -g wrangler'));
    console.log(chalk.dim('   Or cfman will use: ') + chalk.cyan('npx wrangler'));
    console.log();
  } else if (!hasTokens && authStatus !== 'authenticated') {
    console.log(chalk.yellow('💡 ') + chalk.bold('Next Step: Set up authentication'));
    console.log(chalk.dim('   Option 1: ') + chalk.cyan('cfman token add --name myaccount --token your_token'));
    console.log(chalk.dim('   Option 2: ') + chalk.cyan('wrangler auth login'));
    console.log();
  } else if (hasTokens || authStatus === 'authenticated') {
    console.log(chalk.green('🎉 ') + chalk.bold('You\'re all set! Ready to go:'));
    if (hasTokens) {
      const accounts = await listAccounts();
      console.log(chalk.dim('   Try: ') + chalk.cyan(`cfman wrangler --account ${accounts[0]} whoami`));
    } else {
      console.log(chalk.dim('   Try: ') + chalk.cyan('cfman wrangler whoami'));
    }
    console.log();
  }
}

/**
 * Interactive setup for new users
 */
async function runSetup(): Promise<void> {
  console.log();
  console.log(chalk.bold.blue('🚀 ') + chalk.bold.white('cfman Setup Wizard'));
  console.log(chalk.dim('   Let\'s get you up and running!'));
  console.log();
  console.log(chalk.cyan('  ┌─────────────────────────────────────┐'));
  console.log(chalk.cyan('  │ ') + chalk.bold('Step 1: Check Wrangler availability') + chalk.cyan('  │'));
  console.log(chalk.cyan('  └─────────────────────────────────────┘'));

  // Check Wrangler first
  const wranglerInstalled = await checkWranglerInstalled();
  if (!wranglerInstalled) {
    console.log(chalk.red('  ❌ Wrangler is not available'));
    console.log();
    console.log(chalk.yellow('  📦 Don\'t worry! You have options:'));
    console.log(chalk.blue('     1️⃣  Install globally (recommended):'));
    console.log(chalk.cyan('       npm install -g wrangler'));
    console.log();
    console.log(chalk.blue('     2️⃣  cfman will automatically use npx wrangler'));
    console.log(chalk.dim('       (slower but works without global install)'));
    console.log();
    console.log(chalk.blue('  🔄 Try running a command to test:'));
    console.log(chalk.cyan('     cfman wrangler --help'));
    return;
  }

  console.log(chalk.green('  ✅ Wrangler is available'));
  console.log();
  console.log(chalk.cyan('  ┌─────────────────────────────────────┐'));
  console.log(chalk.cyan('  │ ') + chalk.bold('Step 2: Check authentication') + chalk.cyan('       │'));
  console.log(chalk.cyan('  └─────────────────────────────────────┘'));

  // Check if they have tokens or auth
  const hasTokens = await hasAnyTokens();
  const authStatus = await getWranglerAuthStatus();

  if (hasTokens) {
    console.log(chalk.green('  ✅ You already have accounts configured'));
    const accounts = await listAccounts();
    console.log();
    console.log(chalk.bold('  🏷️  Your accounts:'));
    accounts.forEach(account => {
      console.log(`     • ${chalk.cyan(account)}`);
    });
    console.log();
    console.log(chalk.green('  🎉 You\'re ready! Try this:'));
    console.log(chalk.cyan(`     cfman wrangler --account ${accounts[0]} whoami`));
    return;
  }

  if (authStatus === 'authenticated') {
    console.log(chalk.green('  ✅ Wrangler is already authenticated'));
    console.log();
    console.log(chalk.blue('  🌐 You can use your default Wrangler auth:'));
    console.log(chalk.cyan('     cfman wrangler whoami'));
    console.log();
    console.log(chalk.yellow('  💡 Or add accounts for multi-account support:'));
    console.log(chalk.cyan('     cfman token add --name myaccount --token your_token'));
    return;
  }

  // Neither tokens nor auth
  console.log(chalk.yellow('  ⚠️  No authentication configured'));
  console.log();
  console.log(chalk.cyan('  ┌─────────────────────────────────────┐'));
  console.log(chalk.cyan('  │ ') + chalk.bold('Step 3: Choose authentication method') + chalk.cyan(' │'));
  console.log(chalk.cyan('  └─────────────────────────────────────┘'));
  console.log();
  console.log(chalk.blue('  🎯 You have two great options:'));
  console.log();
  console.log(chalk.green('  1️⃣  API Tokens ') + chalk.dim('(recommended for multiple accounts)'));
  console.log(chalk.cyan('     cfman token add --name myaccount --token your_token'));
  console.log();
  console.log(chalk.blue('  2️⃣  Wrangler Auth ') + chalk.dim('(browser-based, single account)'));
  console.log(chalk.cyan('     wrangler auth login'));
  console.log();
  console.log(chalk.yellow('  💡 ') + chalk.bold('Pro tip: ') + chalk.dim('API tokens are more secure and allow managing multiple Cloudflare accounts easily!'));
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
