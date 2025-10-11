#!/bin/bash

# 🚀 cfman Release Script
# Makes releasing with provenance super easy

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}🚀 cfman Release Helper${NC}\n"

# Check if on main branch
BRANCH=$(git branch --show-current)
if [ "$BRANCH" != "main" ]; then
    echo -e "${RED}❌ You must be on the 'main' branch to release${NC}"
    echo -e "Current branch: ${YELLOW}$BRANCH${NC}"
    exit 1
fi

# Check if working directory is clean
if [ -n "$(git status --porcelain)" ]; then
    echo -e "${RED}❌ Working directory is not clean${NC}"
    echo -e "Please commit or stash your changes first"
    git status --short
    exit 1
fi

# Pull latest changes
echo -e "${YELLOW}📥 Pulling latest changes...${NC}"
git pull origin main

# Show current version
CURRENT_VERSION=$(node -p "require('./package.json').version")
echo -e "\n${YELLOW}Current version:${NC} v$CURRENT_VERSION"

# Ask for version bump type
echo -e "\n${YELLOW}What type of release is this?${NC}"
echo "1) patch (bug fixes)       - $CURRENT_VERSION → $(npm version patch --no-git-tag-version 2>/dev/null && node -p "require('./package.json').version" && git checkout -- package.json)"
echo "2) minor (new features)    - $CURRENT_VERSION → $(npm version minor --no-git-tag-version 2>/dev/null && node -p "require('./package.json').version" && git checkout -- package.json)"
echo "3) major (breaking changes) - $CURRENT_VERSION → $(npm version major --no-git-tag-version 2>/dev/null && node -p "require('./package.json').version" && git checkout -- package.json)"
echo "4) cancel"
echo ""
read -p "Enter choice [1-4]: " choice

case $choice in
    1) BUMP="patch" ;;
    2) BUMP="minor" ;;
    3) BUMP="major" ;;
    4) echo -e "${YELLOW}Cancelled${NC}"; exit 0 ;;
    *) echo -e "${RED}Invalid choice${NC}"; exit 1 ;;
esac

# Bump version
echo -e "\n${YELLOW}📝 Bumping version...${NC}"
npm version $BUMP --no-git-tag-version
NEW_VERSION=$(node -p "require('./package.json').version")

# Show what will happen
echo -e "\n${GREEN}✨ This will:${NC}"
echo "  1. Commit version bump (v$NEW_VERSION)"
echo "  2. Create git tag (v$NEW_VERSION)"
echo "  3. Push to GitHub"
echo "  4. Trigger automated release with provenance"
echo ""
read -p "Continue? [y/N]: " confirm

if [ "$confirm" != "y" ] && [ "$confirm" != "Y" ]; then
    echo -e "${YELLOW}Cancelled - reverting version bump${NC}"
    git checkout -- package.json
    exit 0
fi

# Commit and tag
echo -e "\n${YELLOW}📦 Creating commit and tag...${NC}"
git add package.json
git commit -m "chore: release v$NEW_VERSION"
git tag "v$NEW_VERSION"

# Push
echo -e "\n${YELLOW}🚀 Pushing to GitHub...${NC}"
git push origin main --tags

# Success
echo -e "\n${GREEN}✅ Success!${NC}"
echo -e "\n${GREEN}🎉 Version v$NEW_VERSION is being published${NC}"
echo -e "\n📊 Watch the progress at:"
echo -e "   ${YELLOW}https://github.com/novincode/cfman/actions${NC}"
echo -e "\n📦 It will appear on npm in ~2-3 minutes:"
echo -e "   ${YELLOW}https://www.npmjs.com/package/cfman${NC}"
echo -e "\n${GREEN}✨ Once published, users can verify provenance:${NC}"
echo -e "   ${YELLOW}npm view cfman@$NEW_VERSION dist.attestations${NC}\n"
