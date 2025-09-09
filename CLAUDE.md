# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Node.js application that automatically posts to Rakuten ROOM. It fetches product data from Rakuten API, generates product descriptions using LM Studio with openai/gpt-oss-20b model, and uses Puppeteer to scrape and post to Rakuten ROOM.

## Commands

- **Start application**: `npm start`
- **Run with specific genre**: `npm start genre 100283`
- **Run with keyword**: `npm start keyword クリスマス`
- **Install dependencies**: `npm install`

Note: No test command is configured (`npm test` will fail).

## Architecture

### Core Components

- **index.ts**: Main entry point with cron job scheduling (runs hourly) and command-line argument parsing
- **postRakutenRoom.ts**: Orchestrates posting process, iterates through products with 1-minute delays
- **scrapeWebsite.ts**: Handles Puppeteer-based web scraping for ROOM posting
- **getRakutenRankingData.ts**: Fetches product data from Rakuten API (by genre or keyword)
- **generateProductDescription.ts**: Uses LM Studio with openai/gpt-oss-20b model to generate product descriptions
- **getGenreIdsByTime.ts**: Time-based genre selection logic
- **parseCommandLineArgs.ts**: Command-line argument parsing

### Execution Flow

1. **Scheduled Mode**: Runs every hour via cron, selects genres based on current time
2. **Manual Mode**: Accepts `genre` or `keyword` arguments for immediate execution
3. For each target:
   - Fetches product ranking data from Rakuten API
   - Generates descriptions via LM Studio
   - Posts to ROOM via web scraping with 1-minute intervals

### Key Dependencies

- **puppeteer**: Web automation for ROOM posting
- **axios**: HTTP requests to Rakuten API
- **openai**: LM Studio API integration (local model)
- **cron**: Scheduled job execution
- **cheerio**: HTML parsing
- **dotenv**: Environment variable management

### Environment Variables

Required in `.env` file:
- `RAKUTEN_API_KEY`: Rakuten API authentication
- `USER_ID`: Rakuten ROOM user ID  
- `USER_PASSWORD`: Rakuten ROOM password

### LM Studio Setup

- LM Studio running on http://127.0.0.1:1234
- openai/gpt-oss-20b model loaded

### TypeScript Configuration

Uses strict TypeScript with CommonJS modules, targeting ES2016.