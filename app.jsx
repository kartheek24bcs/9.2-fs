# ============================================
# COMPLETE GITHUB ACTIONS CI/CD PIPELINE
# ============================================

# This file contains multiple workflow configurations:
# 1. Main CI/CD Pipeline
# 2. GitHub Pages Deployment
# 3. Netlify Deployment
# 4. AWS S3 Deployment
# 5. Docker Build & Push
# 6. Pull Request Checks

# ============================================
# FILE 1: .github/workflows/main.yml
# Main CI/CD Pipeline
# ============================================

name: CI/CD Pipeline

on:
  push:
    branches: [ main, master ]
  pull_request:
    branches: [ main, master ]
  workflow_dispatch:

env:
  NODE_VERSION: '18.x'

jobs:
  # Job 1: Code Quality & Linting
  lint:
    name: Code Quality Check
    runs-on: ubuntu-latest
    
    steps:
    - name: Checkout code
      uses: actions/checkout@v4
      
    - name: Setup Node.js
      uses: actions/setup-node@v4
      with:
        node-version: ${{ env.NODE_VERSION }}
        cache: 'npm'
        
    - name: Install dependencies
      run: npm ci
      
    - name: Run ESLint
      run: npm run lint --if-present
      continue-on-error: true
      
    - name: Check code formatting
      run: npm run format:check --if-present
      continue-on-error: true

  # Job 2: Run Tests
  test:
    name: Run Tests
    runs-on: ubuntu-latest
    needs: lint
    
    strategy:
      matrix:
        node-version: [16.x, 18.x, 20.x]
    
    steps:
    - name: Checkout code
      uses: actions/checkout@v4
      
    - name: Setup Node.js ${{ matrix.node-version }}
      uses: actions/setup-node@v4
      with:
        node-version: ${{ matrix.node-version }}
        cache: 'npm'
        
    - name: Install dependencies
      run: npm ci
      
    - name: Run tests
      run: npm test -- --coverage --watchAll=false
      env:
        CI: true
        
    - name: Upload coverage reports
      uses: codecov/codecov-action@v3
      if: matrix.node-version == '18.x'
      with:
        file: ./coverage/coverage-final.json
        flags: unittests
        name: codecov-umbrella
        fail_ci_if_error: false

  # Job 3: Build Application
  build:
    name: Build Application
    runs-on: ubuntu-latest
    needs: test
    
    steps:
    - name: Checkout code
      uses: actions/checkout@v4
      
    - name: Setup Node.js
      uses: actions/setup-node@v4
      with:
        node-version: ${{ env.NODE_VERSION }}
        cache: 'npm'
        
    - name: Install dependencies
      run: npm ci
      
    - name: Build project
      run: npm run build
      env:
        CI: false
        
    - name: Upload build artifacts
      uses: actions/upload-artifact@v4
      with:
        name: build-artifacts
        path: build/
        retention-days: 7
        
    - name: Check build size
      run: |
        echo "Build size:"
        du -sh build/
        echo "Detailed breakdown:"
        du -h build/* | sort -rh | head -20

  # Job 4: Security Audit
  security:
    name: Security Audit
    runs-on: ubuntu-latest
    
    steps:
    - name: Checkout code
      uses: actions/checkout@v4
      
    - name: Setup Node.js
      uses: actions/setup-node@v4
      with:
        node-version: ${{ env.NODE_VERSION }}
        
    - name: Run npm audit
      run: npm audit --audit-level=moderate
      continue-on-error: true
      
    - name: Check for vulnerabilities
      run: npm audit fix --dry-run


# ============================================
# FILE 2: .github/workflows/deploy-pages.yml
# GitHub Pages Deployment
# ============================================

name: Deploy to GitHub Pages

on:
  push:
    branches: [ main ]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: "pages"
  cancel-in-progress: true

jobs:
  build:
    name: Build
    runs-on: ubuntu-latest
    
    steps:
    - name: Checkout
      uses: actions/checkout@v4
      
    - name: Setup Node.js
      uses: actions/setup-node@v4
      with:
        node-version: '18.x'
        cache: 'npm'
        
    - name: Install dependencies
      run: npm ci
      
    - name: Build
      run: npm run build
      env:
        CI: false
        PUBLIC_URL: /${{ github.event.repository.name }}
        
    - name: Setup Pages
      uses: actions/configure-pages@v4
      
    - name: Upload artifact
      uses: actions/upload-pages-artifact@v3
      with:
        path: ./build

  deploy:
    name: Deploy
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    needs: build
    
    steps:
    - name: Deploy to GitHub Pages
      id: deployment
      uses: actions/deploy-pages@v4


# ============================================
# FILE 3: .github/workflows/deploy-netlify.yml
# Netlify Deployment
# ============================================

name: Deploy to Netlify

on:
  push:
    branches: [ main ]
  pull_request:
    branches: [ main ]

jobs:
  deploy:
    name: Deploy to Netlify
    runs-on: ubuntu-latest
    
    steps:
    - name: Checkout code
      uses: actions/checkout@v4
      
    - name: Setup Node.js
      uses: actions/setup-node@v4
      with:
        node-version: '18.x'
        cache: 'npm'
        
    - name: Install dependencies
      run: npm ci
      
    - name: Build project
      run: npm run build
      env:
        CI: false
        
    - name: Deploy to Netlify
      uses: nwtgck/actions-netlify@v2.1
      with:
        publish-dir: './build'
        production-branch: main
        github-token: ${{ secrets.GITHUB_TOKEN }}
        deploy-message: "Deploy from GitHub Actions"
        enable-pull-request-comment: true
        enable-commit-comment: true
        overwrites-pull-request-comment: true
      env:
        NETLIFY_AUTH_TOKEN: ${{ secrets.NETLIFY_AUTH_TOKEN }}
        NETLIFY_SITE_ID: ${{ secrets.NETLIFY_SITE_ID }}
      timeout-minutes: 5


# ============================================
# FILE 4: .github/workflows/deploy-s3.yml
# AWS S3 Deployment
# ============================================

name: Deploy to AWS S3

on:
  push:
    branches: [ main ]
  workflow_dispatch:

env:
  AWS_REGION: us-east-1

jobs:
  deploy:
    name: Deploy to S3
    runs-on: ubuntu-latest
    
    steps:
    - name: Checkout code
      uses: actions/checkout@v4
      
    - name: Setup Node.js
      uses: actions/setup-node@v4
      with:
        node-version: '18.x'
        cache: 'npm'
        
    - name: Install dependencies
      run: npm ci
      
    - name: Build project
      run: npm run build
      env:
        CI: false
        
    - name: Configure AWS credentials
      uses: aws-actions/configure-aws-credentials@v4
      with:
        aws-access-key-id: ${{ secrets.AWS_ACCESS_KEY_ID }}
        aws-secret-access-key: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
        aws-region: ${{ env.AWS_REGION }}
        
    - name: Deploy to S3
      run: |
        aws s3 sync build/ s3://${{ secrets.S3_BUCKET_NAME }} \
          --delete \
          --cache-control max-age=31536000,public \
          --exclude "index.html" \
          --exclude "service-worker.js"
        
        aws s3 cp build/index.html s3://${{ secrets.S3_BUCKET_NAME }}/ \
          --cache-control max-age=0,no-cache,no-store,must-revalidate \
          --content-type "text/html"
          
    - name: Invalidate CloudFront cache
      if: secrets.CLOUDFRONT_DISTRIBUTION_ID != ''
      run: |
        aws cloudfront create-invalidation \
          --distribution-id ${{ secrets.CLOUDFRONT_DISTRIBUTION_ID }} \
          --paths "/*"


# ============================================
# FILE 5: .github/workflows/docker-build.yml
# Docker Build & Push
# ============================================

name: Build and Push Docker Image

on:
  push:
    branches: [ main ]
    tags: [ 'v*.*.*' ]
  pull_request:
    branches: [ main ]

env:
  REGISTRY: ghcr.io
  IMAGE_NAME: ${{ github.repository }}

jobs:
  build-and-push:
    name: Build and Push Docker Image
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
      
    steps:
    - name: Checkout code
      uses: actions/checkout@v4
      
    - name: Set up Docker Buildx
      uses: docker/setup-buildx-action@v3
      
    - name: Log in to Container Registry
      if: github.event_name != 'pull_request'
      uses: docker/login-action@v3
      with:
        registry: ${{ env.REGISTRY }}
        username: ${{ github.actor }}
        password: ${{ secrets.GITHUB_TOKEN }}
        
    - name: Extract metadata
      id: meta
      uses: docker/metadata-action@v5
      with:
        images: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}
        tags: |
          type=ref,event=branch
          type=ref,event=pr
          type=semver,pattern={{version}}
          type=semver,pattern={{major}}.{{minor}}
          type=sha
          
    - name: Build and push Docker image
      uses: docker/build-push-action@v5
      with:
        context: .
        push: ${{ github.event_name != 'pull_request' }}
        tags: ${{ steps.meta.outputs.tags }}
        labels: ${{ steps.meta.outputs.labels }}
        cache-from: type=gha
        cache-to: type=gha,mode=max


# ============================================
# FILE 6: .github/workflows/pr-checks.yml
# Pull Request Checks
# ============================================

name: Pull Request Checks

on:
  pull_request:
    types: [opened, synchronize, reopened]

jobs:
  validate:
    name: Validate PR
    runs-on: ubuntu-latest
    
    steps:
    - name: Checkout code
      uses: actions/checkout@v4
      with:
        fetch-depth: 0
        
    - name: Setup Node.js
      uses: actions/setup-node@v4
      with:
        node-version: '18.x'
        cache: 'npm'
        
    - name: Install dependencies
      run: npm ci
      
    - name: Run tests
      run: npm test -- --coverage --watchAll=false
      env:
        CI: true
        
    - name: Build
      run: npm run build
      env:
        CI: false
        
    - name: Check bundle size
      uses: andresz1/size-limit-action@v1
      with:
        github_token: ${{ secrets.GITHUB_TOKEN }}
        
    - name: Comment PR
      uses: actions/github-script@v7
      if: always()
      with:
        script: |
          const output = `#### Tests 🧪\`${{ job.status }}\`
          #### Build 🏗️\`${{ job.status }}\`
          
          *Pushed by: @${{ github.actor }}, Action: \`${{ github.event_name }}\`*`;
          
          github.rest.issues.createComment({
            issue_number: context.issue.number,
            owner: context.repo.owner,
            repo: context.repo.repo,
            body: output
          })


# ============================================
# FILE 7: .github/workflows/scheduled-tests.yml
# Scheduled Tests (Nightly)
# ============================================

name: Scheduled Tests

on:
  schedule:
    - cron: '0 2 * * *'  # Run at 2 AM UTC daily
  workflow_dispatch:

jobs:
  test:
    name: Nightly Tests
    runs-on: ubuntu-latest
    
    steps:
    - name: Checkout code
      uses: actions/checkout@v4
      
    - name: Setup Node.js
      uses: actions/setup-node@v4
      with:
        node-version: '18.x'
        cache: 'npm'
        
    - name: Install dependencies
      run: npm ci
      
    - name: Run full test suite
      run: npm test -- --coverage --watchAll=false
      env:
        CI: true
        
    - name: Run integration tests
      run: npm run test:integration --if-present
      
    - name: Run E2E tests
      run: npm run test:e2e --if-present
      
    - name: Upload test results
      if: always()
      uses: actions/upload-artifact@v4
      with:
        name: test-results
        path: |
          coverage/
          test-results/


# ============================================
# SETUP INSTRUCTIONS
# ============================================

## 1. Create GitHub Repository
## 2. Add these workflow files to .github/workflows/
## 3. Configure Secrets (if needed)

# For Netlify:
# - NETLIFY_AUTH_TOKEN
# - NETLIFY_SITE_ID

# For AWS S3:
# - AWS_ACCESS_KEY_ID
# - AWS_SECRET_ACCESS_KEY
# - S3_BUCKET_NAME
# - CLOUDFRONT_DISTRIBUTION_ID (optional)

# For Docker (automatic via GitHub):
# - GITHUB_TOKEN (auto-provided)

## 4. Update package.json scripts

# Add to package.json:
{
  "scripts": {
    "start": "react-scripts start",
    "build": "react-scripts build",
    "test": "react-scripts test",
    "eject": "react-scripts eject",
    "lint": "eslint src/",
    "format:check": "prettier --check src/"
  }
}

## 5. Enable GitHub Pages (if using)
# Go to: Settings > Pages > Source: GitHub Actions

## 6. Commit and Push

git add .github/
git commit -m "Add CI/CD workflows"
git push origin main

## 7. Monitor Workflows
# Go to: https://github.com/YOUR_USERNAME/YOUR_REPO/actions


# ============================================
# VERIFICATION CHECKLIST
# ============================================

# ✓ Workflows trigger on push to main
# ✓ Tests run automatically
# ✓ Build process completes
# ✓ Artifacts are uploaded
# ✓ Multiple Node versions tested
# ✓ Security audit runs
# ✓ Code quality checks pass
# ✓ Deployment configured (optional)
# ✓ Pull request checks enabled
# ✓ Status badges visible
# ✓ Scheduled tests configured


# ============================================
# TROUBLESHOOTING
# ============================================

# Issue: Tests fail in CI but pass locally
# Solution: Add CI=true to test command

# Issue: Build fails due to warnings
# Solution: Set CI=false in build step

# Issue: Deployment fails
# Solution: Check secrets are properly set

# Issue: Node modules cache not working
# Solution: Ensure package-lock.json is committed

# Issue: Workflow doesn't trigger
# Solution: Check branch names match (main vs master)


# ============================================
# OPTIONAL: Add Status Badges to README.md
# ============================================

# Add these to your README.md:

[![CI/CD Pipeline](https://github.com/USERNAME/REPO/actions/workflows/main.yml/badge.svg)](https://github.com/USERNAME/REPO/actions/workflows/main.yml)
[![Deploy to GitHub Pages](https://github.com/USERNAME/REPO/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/USERNAME/REPO/actions/workflows/deploy-pages.yml)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)


# ============================================
# ADVANCED FEATURES
# ============================================

# 1. Parallel job execution
# 2. Matrix testing across Node versions
# 3. Conditional deployments
# 4. Artifact retention
# 5. Cache management
# 6. Secret management
# 7. Environment protection rules
# 8. Manual workflow triggers
# 9. Scheduled runs
# 10. PR comments with results
