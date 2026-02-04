import { execa, type ExecaError } from "execa";
import chalk from "chalk";
import ora from "ora";

/**
 * Sanitize sensitive tokens from error messages to prevent credential leaks
 */
function sanitizeTokens(message: string): string {
  // Cloudflare API tokens (format: cf_XXXX or longer alphanumeric strings)
  // Also catches tokens passed via environment variables that might appear in errors
  return message
    .replace(/cf_[a-zA-Z0-9_-]+/g, "[REDACTED]")
    .replace(
      /CLOUDFLARE_API_TOKEN=["']?[^"'\s]+["']?/g,
      "CLOUDFLARE_API_TOKEN=[REDACTED]",
    )
    .replace(/Bearer\s+[a-zA-Z0-9_-]+/gi, "Bearer [REDACTED]");
}

export type ProjectType = "workers" | "pages" | "unknown";

export interface WranglerOptions {
  env?: string | undefined;
  token: string;
  extraArgs?: string[] | undefined;
  silent?: boolean | undefined;
}

/**
 * Check if Wrangler is installed and available, with npx fallback
 */
export async function checkWranglerInstalled(): Promise<boolean> {
  try {
    // First try direct wrangler command
    await execa("wrangler", ["--version"], {
      stdio: "pipe",
      timeout: 5000,
    });
    return true;
  } catch {
    try {
      // Fallback to npx wrangler
      await execa("npx", ["wrangler", "--version"], {
        stdio: "pipe",
        timeout: 10000,
      });
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Get the appropriate wrangler command (direct or via npx)
 */
export async function getWranglerCommand(): Promise<{
  cmd: string;
  args: string[];
}> {
  try {
    // First try direct wrangler
    await execa("wrangler", ["--version"], {
      stdio: "pipe",
      timeout: 5000,
    });
    return { cmd: "wrangler", args: [] };
  } catch {
    // Fallback to npx
    return { cmd: "npx", args: ["wrangler"] };
  }
}

/**
 * Get current Wrangler auth status
 */
export async function getWranglerAuthStatus(): Promise<
  "authenticated" | "not-authenticated" | "unknown"
> {
  try {
    const { cmd, args } = await getWranglerCommand();
    const result = await execa(cmd, [...args, "whoami"], {
      stdio: "pipe",
      timeout: 10000,
      reject: false,
    });

    if (result.exitCode === 0) {
      return "authenticated";
    } else {
      return "not-authenticated";
    }
  } catch {
    return "unknown";
  }
}

/**
 * Run a Wrangler command with the specified token
 */
export async function runWranglerCommand(
  command: string[],
  options: WranglerOptions,
): Promise<{
  success: boolean;
  output?: string | undefined;
  error?: string | undefined;
}> {
  const { token, silent = false, extraArgs = [] } = options;

  // Get the appropriate wrangler command
  const { cmd, args } = await getWranglerCommand();

  // Combine command with extra arguments
  const fullCommand = [...args, ...command, ...extraArgs];

  const spinner = silent
    ? null
    : ora(`Running: ${cmd} ${fullCommand.join(" ")}`).start();

  try {
    const result = await execa(cmd, fullCommand, {
      env: {
        ...process.env,
        CLOUDFLARE_API_TOKEN: token,
      },
      stdio: silent ? "pipe" : "inherit",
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

    let errorMessage = "Unknown error";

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

    // Sanitize any tokens that might appear in error messages
    errorMessage = sanitizeTokens(errorMessage);

    if (!silent) {
      console.error(chalk.red("Error details:"), errorMessage);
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
  extraArgs?: string[] | undefined,
  projectType?: ProjectType,
): Promise<{ success: boolean; error?: string | undefined }> {
  const deployCommand = [];

  if (projectType === "pages") {
    deployCommand.push("pages", "deploy");
    // For Pages, add output directory if not specified in extraArgs
    if (!extraArgs?.some((arg) => !arg.startsWith("--"))) {
      deployCommand.push("out"); // Default for Next.js
    }
  } else {
    deployCommand.push("deploy");
    if (env) {
      deployCommand.push("--env", env);
    }
  }

  const projectTypeDisplay = projectType === "pages" ? "Pages" : "Workers";
  console.log(
    chalk.blue(
      `🚀 Deploying ${projectTypeDisplay} with account: ${chalk.bold(accountName)}`,
    ),
  );
  if (env && projectType !== "pages") {
    console.log(chalk.blue(`📦 Environment: ${chalk.bold(env)}`));
  }

  const result = await runWranglerCommand(deployCommand, {
    token,
    extraArgs: extraArgs || undefined,
  });

  if (result.success) {
    console.log(
      chalk.green(
        `\n🎉 Successfully deployed ${projectTypeDisplay} using account "${accountName}"`,
      ),
    );
  }

  return result;
}

/**
 * Detect the type of deployment (Workers or Pages)
 */
export async function detectDeploymentType(
  forcePagesMode?: boolean,
  forceWorkersMode?: boolean,
): Promise<ProjectType> {
  if (forcePagesMode) return "pages";
  if (forceWorkersMode) return "workers";

  try {
    const { promises: fs } = await import("fs");

    // Check for wrangler.toml (Workers)
    try {
      const wranglerConfig = await fs.readFile("wrangler.toml", "utf-8");
      // Check if it's a Pages project in wrangler.toml
      if (
        wranglerConfig.includes("[env.") &&
        wranglerConfig.includes("pages")
      ) {
        return "pages";
      }
      return "workers";
    } catch {
      // No wrangler.toml, check for Pages indicators
    }

    // Check for typical Next.js/Pages structure
    try {
      const packageJson = await fs.readFile("package.json", "utf-8");
      const pkg = JSON.parse(packageJson);

      // Check for Next.js or Pages-related dependencies/scripts
      const isPagesProject = !!(
        pkg.dependencies?.["next"] ||
        pkg.devDependencies?.["next"] ||
        pkg.dependencies?.["@cloudflare/next-on-pages"] ||
        pkg.devDependencies?.["@cloudflare/next-on-pages"] ||
        pkg.scripts?.["pages:build"] ||
        pkg.scripts?.deploy?.includes("pages")
      );

      if (isPagesProject) return "pages";

      // Check for Workers indicators
      const isWorkersProject = !!(
        pkg.dependencies?.wrangler ||
        pkg.devDependencies?.wrangler ||
        pkg.scripts?.deploy?.includes("wrangler deploy") ||
        pkg.scripts?.dev?.includes("wrangler")
      );

      if (isWorkersProject) return "workers";
    } catch {
      // No package.json
    }

    // Check for typical file structures
    try {
      await fs.access("out");
      await fs.access("next.config.js");
      return "pages"; // Likely a Next.js project
    } catch {
      // Not a Next.js project
    }

    try {
      await fs.access("dist");
      await fs.access("src/index.ts");
      return "workers"; // Likely a Workers project
    } catch {
      // Unknown structure
    }

    return "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * Check if we're in a valid project directory
 */
export async function isProjectDirectory(
  projectType: ProjectType,
): Promise<boolean> {
  if (projectType === "unknown") return false;

  try {
    const { promises: fs } = await import("fs");

    if (projectType === "pages") {
      // For Pages, check for typical Next.js structure or build output
      try {
        await fs.access("package.json");
        return true; // Any directory with package.json can potentially be a Pages project
      } catch {
        return false;
      }
    }

    if (projectType === "workers") {
      // For Workers, prefer wrangler.toml but also accept package.json with wrangler
      try {
        await fs.access("wrangler.toml");
        return true;
      } catch {
        try {
          const packageJson = await fs.readFile("package.json", "utf-8");
          const pkg = JSON.parse(packageJson);
          return !!(
            pkg.dependencies?.wrangler || pkg.devDependencies?.wrangler
          );
        } catch {
          return false;
        }
      }
    }

    return false;
  } catch {
    return false;
  }
}

/**
 * Show helpful suggestions based on project type
 */
export function showProjectHelp(projectType: ProjectType): void {
  if (projectType === "pages") {
    console.log(
      chalk.yellow(
        "⚠️ You don't seem to be in a Cloudflare Pages project directory.",
      ),
    );
    console.log();
    console.log("To create a new Pages project:");
    console.log(
      chalk.cyan(
        "  npm create cloudflare@latest my-pages-app -- --framework next",
      ),
    );
    console.log();
    console.log("Or if you have an existing Next.js project:");
    console.log(chalk.cyan("  npm install @cloudflare/next-on-pages"));
    console.log(
      chalk.cyan('  Add build script: "pages:build": "next-on-pages"'),
    );
  } else if (projectType === "workers") {
    console.log(
      chalk.yellow(
        "⚠️ You don't seem to be in a Cloudflare Workers project directory.",
      ),
    );
    console.log();
    console.log("To create a new Workers project:");
    console.log(chalk.cyan("  npm create cloudflare@latest my-worker"));
    console.log();
    console.log("Or make sure you have:");
    console.log(chalk.cyan("  • wrangler.toml file in your project root"));
    console.log(chalk.cyan("  • Wrangler installed (npm install wrangler)"));
  } else {
    console.log(chalk.yellow("⚠️ Unable to detect project type."));
    console.log();
    console.log("This directory doesn't appear to be a Cloudflare project.");
    console.log();
    console.log("To create a new project:");
    console.log(
      chalk.cyan("  • Workers: npm create cloudflare@latest my-worker"),
    );
    console.log(
      chalk.cyan(
        "  • Pages: npm create cloudflare@latest my-pages-app -- --framework next",
      ),
    );
  }
}

/**
 * Check if we're in a Wrangler project directory (legacy function for compatibility)
 */
export async function isWranglerProject(): Promise<boolean> {
  try {
    const { promises: fs } = await import("fs");

    // Check for wrangler.toml
    await fs.access("wrangler.toml");
    return true;
  } catch {
    // Check for package.json with wrangler dependency
    try {
      const { promises: fs } = await import("fs");
      const packageJson = await fs.readFile("package.json", "utf-8");
      const pkg = JSON.parse(packageJson);

      return !!(
        pkg.dependencies?.wrangler ||
        pkg.devDependencies?.wrangler ||
        pkg.scripts?.deploy?.includes("wrangler")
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
  console.log(
    chalk.yellow("⚠️ You don't seem to be in a Wrangler project directory."),
  );
  console.log();
  console.log("To create a new Cloudflare Worker project:");
  console.log(chalk.cyan("  npm create cloudflare@latest my-worker"));
  console.log();
  console.log("Or if you have an existing project, make sure you have:");
  console.log(chalk.cyan("  • wrangler.toml file in your project root"));
  console.log(chalk.cyan("  • Wrangler installed (npm install wrangler)"));
}
