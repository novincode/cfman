import { Command } from 'commander';
import chalk from 'chalk';
import inquirer from 'inquirer';
import { 
  getToken, 
  listAccounts, 
  hasAnyTokens 
} from '../utils/config';
import { 
  deployWithWrangler,
  checkWranglerInstalled,
  getWranglerAuthStatus,
  detectDeploymentType,
  isProjectDirectory,
  showProjectHelp
} from '../utils/shell';

/**
 * Create and configure the deploy command
 */
export function createDeployCommand(): Command {
  const deployCmd = new Command('deploy')
    .description('Deploy using Wrangler with the specified account (Workers or Pages)')
    .option('-a, --account <name>', 'Account name to use for deployment')
    .option('-e, --env <environment>', 'Environment to deploy to (e.g., staging, production)')
    .option('--pages', 'Deploy as Cloudflare Pages (default: auto-detect)')
    .option('--workers', 'Deploy as Cloudflare Workers (default: auto-detect)')
    .option('--dry-run', 'Show what would be deployed without actually deploying')
    .allowUnknownOption(true) // Allow passing through extra Wrangler options
    .action(async (options, command) => {
      // Get extra arguments that weren't parsed by commander
      const extraArgs = command.args || [];
      
      await handleDeploy(options.account, options.env, options.dryRun, extraArgs, options.pages, options.workers);
    });

  return deployCmd;
}

/**
 * Handle the deploy command
 */
async function handleDeploy(
  accountArg?: string,
  env?: string,
  dryRun?: boolean,
  extraArgs: string[] = [],
  forcePagesMode?: boolean,
  forceWorkersMode?: boolean
): Promise<void> {
  try {
    // Detect deployment type (Pages vs Workers)
    const deploymentType = await detectDeploymentType(forcePagesMode, forceWorkersMode);
    
    // First, check if we're in a project directory
    const isProject = await isProjectDirectory(deploymentType);
    if (!isProject) {
      showProjectHelp(deploymentType);
      process.exit(1);
    }

    // Check if Wrangler is installed
    const wranglerInstalled = await checkWranglerInstalled();
    if (!wranglerInstalled) {
      console.error(chalk.red('❌ Wrangler is not installed or not in PATH'));
      console.log();
      console.log('Please install Wrangler:');
      console.log(chalk.cyan('  npm install -g wrangler'));
      console.log('or');
      console.log(chalk.cyan('  npm install wrangler'));
      process.exit(1);
    }

    // Check if any tokens are configured
    const hasTokens = await hasAnyTokens();
    const wranglerAuthStatus = await getWranglerAuthStatus();
    
    if (!hasTokens && wranglerAuthStatus !== 'authenticated') {
      console.log(chalk.yellow('⚠️ No accounts configured and Wrangler is not authenticated'));
      console.log();
      console.log('You have two options:');
      console.log(chalk.blue('1. Add a token for multi-account support:'));
      console.log(chalk.cyan('   cfman token add --name myaccount --token your_token'));
      console.log();
      console.log(chalk.blue('2. Authenticate with Wrangler directly:'));
      console.log(chalk.cyan('   wrangler auth login'));
      process.exit(1);
    }

    let accountName = accountArg;
    let token: string | null = null;

    // If account not specified, try to select from available accounts
    if (!accountName && hasTokens) {
      const accounts = await listAccounts();
      
      if (accounts.length === 1) {
        // Only one account, use it automatically
        accountName = accounts[0];
        console.log(chalk.blue(`🔧 Using account: ${chalk.bold(accountName)}`));
      } else if (accounts.length > 1) {
        // Multiple accounts, prompt user to select
        const accountChoices = [
          ...accounts.map(account => ({ name: account, value: account })),
          { name: '🌐 Use Wrangler default auth (if available)', value: '__default__' }
        ];
        
        const selectAnswer = await inquirer.prompt<{ accountName: string }>({
          type: 'list',
          name: 'accountName',
          message: 'Select account to deploy with:',
          choices: accountChoices,
        });
        
        if (selectAnswer.accountName === '__default__') {
          accountName = undefined;
        } else {
          accountName = selectAnswer.accountName;
        }
      }
    }

    // Get token if account is specified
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
    } else {
      // No account specified, check if Wrangler is authenticated
      if (wranglerAuthStatus !== 'authenticated') {
        console.error(chalk.red('❌ No account specified and Wrangler is not authenticated'));
        console.log();
        console.log('Please either:');
        console.log(chalk.cyan('  • Specify an account: cfman deploy --account myaccount'));
        console.log(chalk.cyan('  • Authenticate Wrangler: wrangler auth login'));
        process.exit(1);
      }
      
      console.log(chalk.blue('🌐 Using default Wrangler authentication'));
    }

    // Show deployment summary
    console.log();
    console.log(chalk.bold('🚀 Deployment Summary:'));
    console.log(`  Type: ${chalk.cyan(deploymentType === 'pages' ? 'Cloudflare Pages' : 'Cloudflare Workers')}`);
    if (accountName && token) {
      console.log(`  Account: ${chalk.cyan(accountName)}`);
    } else {
      console.log(`  Account: ${chalk.cyan('Wrangler default')}`);
    }
    
    if (env) {
      console.log(`  Environment: ${chalk.cyan(env)}`);
    }
    
    if (extraArgs.length > 0) {
      console.log(`  Extra args: ${chalk.cyan(extraArgs.join(' '))}`);
    }
    
    if (dryRun) {
      console.log(`  Mode: ${chalk.yellow('DRY RUN')}`);
    }
    
    console.log();

    // If dry run, just show what would be executed
    if (dryRun) {
      console.log(chalk.yellow('🔍 Dry run - would execute:'));
      const command = ['wrangler'];
      
      if (deploymentType === 'pages') {
        command.push('pages', 'deploy');
        // For Pages, typically we deploy a build directory
        if (!extraArgs.some(arg => !arg.startsWith('--'))) {
          // No directory specified, add common defaults
          command.push('out'); // Next.js default output directory
        }
      } else {
        command.push('deploy');
      }
      
      if (env && deploymentType !== 'pages') {
        command.push('--env', env);
      }
      command.push(...extraArgs);
      console.log(chalk.dim(`  ${command.join(' ')}`));
      if (accountName && token) {
        console.log(chalk.dim(`  with CLOUDFLARE_API_TOKEN set for account "${accountName}"`));
      }
      return;
    }

    // Execute the deployment
    if (accountName && token) {
      const result = await deployWithWrangler(accountName, token, env, extraArgs, deploymentType);
      if (!result.success) {
        console.error(chalk.red('❌ Deployment failed'));
        if (result.error) {
          console.error(chalk.red(result.error));
        }
        process.exit(1);
      }
    } else {
      // Use Wrangler's default authentication
      const authType = deploymentType === 'pages' ? 'Pages' : 'Workers';
      console.log(chalk.blue(`🌐 Deploying ${authType} with Wrangler default authentication...`));
      
      // Import execa here to avoid circular dependencies
      const { execa } = await import('execa');
      
      const deployCommand = [];
      if (deploymentType === 'pages') {
        deployCommand.push('pages', 'deploy');
        // For Pages, add output directory if not specified
        if (!extraArgs.some(arg => !arg.startsWith('--'))) {
          deployCommand.push('out'); // Default for Next.js
        }
      } else {
        deployCommand.push('deploy');
        if (env) deployCommand.push('--env', env);
      }
      deployCommand.push(...extraArgs);
      
      try {
        await execa('wrangler', deployCommand, {
          stdio: 'inherit',
          timeout: 300000, // 5 minutes
        });
        console.log(chalk.green(`\n🎉 Successfully deployed ${authType} using Wrangler default authentication`));
      } catch (error) {
        console.error(chalk.red('❌ Deployment failed'));
        process.exit(1);
      }
    }

  } catch (error) {
    console.error(chalk.red('Error during deployment:'), error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
