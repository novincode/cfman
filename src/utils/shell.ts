import { execa, type ExecaError } from 'execa';
import chalk from 'chalk';
import ora from 'ora';

export interface WranglerOptions {
  env?: string | undefined;
  token: string;
  extraArgs?: string[] | undefined;
  silent?: boolean | undefined;
}

/**
 * Check if Wrangler is installed and available
 */
export async function checkWranglerInstalled(): Promise<boolean> {
  try {
    await execa('wrangler', ['--version'], { 
      stdio: 'pipe',
      timeout: 5000
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Get current Wrangler auth status
 */
export async function getWranglerAuthStatus(): Promise<'authenticated' | 'not-authenticated' | 'unknown'> {
  try {
    const result = await execa('wrangler', ['whoami'], { 
      stdio: 'pipe',
      timeout: 10000,
      reject: false
    });
    
    if (result.exitCode === 0) {
      return 'authenticated';
    } else {
      return 'not-authenticated';
    }
  } catch {
    return 'unknown';
  }
}

/**
 * Run a Wrangler command with the specified token
 */
export async function runWranglerCommand(
  command: string[], 
  options: WranglerOptions
): Promise<{ success: boolean; output?: string | undefined; error?: string | undefined }> {
  const { token, silent = false, extraArgs = [] } = options;
  
  // Combine command with extra arguments
  const fullCommand = [...command, ...extraArgs];
  
  const spinner = silent ? null : ora(`Running: wrangler ${fullCommand.join(' ')}`).start();
  
  try {
    const result = await execa('wrangler', fullCommand, {
      env: {
        ...process.env,
        CLOUDFLARE_API_TOKEN: token,
      },
      stdio: silent ? 'pipe' : 'inherit',
      timeout: 300000, // 5 minutes timeout
    });
    
    if (spinner) {
      spinner.succeed(chalk.green(`✓ Command completed successfully`));
    }
    
    return {
      success: true,
      output: result.stdout || undefined,
    };
  } catch (error) {
    const execaError = error as ExecaError;
    
    if (spinner) {
      spinner.fail(chalk.red(`✗ Command failed`));
    }
    
    let errorMessage = 'Unknown error';
    
    if (execaError.exitCode) {
      errorMessage = `Command failed with exit code ${execaError.exitCode}`;
      if (execaError.stderr) {
        errorMessage += `\n${execaError.stderr}`;
      }
    } else if (execaError.signal) {
      errorMessage = `Command was killed with signal ${execaError.signal}`;
    } else if (execaError.message) {
      errorMessage = execaError.message;
    }
    
    if (!silent) {
      console.error(chalk.red('Error details:'), errorMessage);
    }
    
    return {
      success: false,
      error: errorMessage,
    };
  }
}

/**
 * Deploy using Wrangler with the specified account token
 */
export async function deployWithWrangler(
  accountName: string,
  token: string,
  env?: string | undefined,
  extraArgs?: string[] | undefined
): Promise<{ success: boolean; error?: string | undefined }> {
  const deployCommand = ['deploy'];
  
  if (env) {
    deployCommand.push('--env', env);
  }
  
  console.log(chalk.blue(`🚀 Deploying with account: ${chalk.bold(accountName)}`));
  if (env) {
    console.log(chalk.blue(`📦 Environment: ${chalk.bold(env)}`));
  }
  
  const result = await runWranglerCommand(deployCommand, {
    token,
    extraArgs: extraArgs || undefined,
  });
  
  if (result.success) {
    console.log(chalk.green(`\n🎉 Successfully deployed using account "${accountName}"`));
  }
  
  return result;
}

/**
 * Check if we're in a Wrangler project directory
 */
export async function isWranglerProject(): Promise<boolean> {
  try {
    const { promises: fs } = await import('fs');
    
    // Check for wrangler.toml
    await fs.access('wrangler.toml');
    return true;
  } catch {
    // Check for package.json with wrangler dependency
    try {
      const { promises: fs } = await import('fs');
      const packageJson = await fs.readFile('package.json', 'utf-8');
      const pkg = JSON.parse(packageJson);
      
      return !!(
        pkg.dependencies?.wrangler ||
        pkg.devDependencies?.wrangler ||
        pkg.scripts?.deploy?.includes('wrangler')
      );
    } catch {
      return false;
    }
  }
}

/**
 * Provide helpful suggestions when not in a Wrangler project
 */
export function showWranglerProjectHelp(): void {
  console.log(chalk.yellow('⚠️ You don\'t seem to be in a Wrangler project directory.'));
  console.log();
  console.log('To create a new Cloudflare Worker project:');
  console.log(chalk.cyan('  npm create cloudflare@latest my-worker'));
  console.log();
  console.log('Or if you have an existing project, make sure you have:');
  console.log(chalk.cyan('  • wrangler.toml file in your project root'));
  console.log(chalk.cyan('  • Wrangler installed (npm install wrangler)'));
}
