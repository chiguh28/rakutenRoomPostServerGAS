#!/usr/bin/env node

import { CronJob } from "cron";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
dotenv.config();

import parseCommandLineArgs from "./src/parseCommandLineArgs";
import {
  getRakutenRankingDataByGenre,
  getRakutenRankingDataByKeyword,
} from "./src/getRakutenRankingData";
import getGenreIdsByTime from "./src/getGenreIdsByTime";
import getNumberToday from "./src/lib/getNumberToday";
import postRakutenRoom from "./src/postRakutenRoom";

// スケジュール設定を読み込む関数
function loadScheduleConfig() {
  try {
    const scheduleFilePath = path.join(__dirname, 'schedule-config.json');
    if (fs.existsSync(scheduleFilePath)) {
      const rawData = fs.readFileSync(scheduleFilePath, 'utf-8');
      const scheduleConfig = JSON.parse(rawData);
      return scheduleConfig;
    }
  } catch (error) {
    console.error('スケジュール設定の読み込みに失敗しました:', error);
  }
  return null;
}

async function runJob() {
  const today = new Date();
  const currentHour = today.getHours();
  
  // Web UIで設定されたスケジュール設定をチェック
  const scheduleConfig = loadScheduleConfig();
  
  if (scheduleConfig && !scheduleConfig.enabled) {
    console.log("スケジュール実行が無効になっています");
    return;
  }
  
  let targetGenres: string[] = [];
  
  if (scheduleConfig && scheduleConfig.schedule && scheduleConfig.schedule[currentHour]) {
    // Web UIで設定されたスケジュールを使用
    targetGenres = [scheduleConfig.schedule[currentHour]];
    console.log(`Web UI設定を使用 - 時間: ${currentHour}, ジャンル: ${targetGenres[0]}`);
  } else {
    // フォールバックとして既存のgetGenreIdsByTime関数を使用
    targetGenres = getGenreIdsByTime(currentHour);
    console.log(`デフォルト設定を使用 - 時間: ${currentHour}, ジャンル: ${targetGenres.join(', ')}`);
  }
  
  if (targetGenres.length === 0) {
    console.log("対象ジャンルなし");
    return;
  }

  for (const genreId of targetGenres) {
    main(getRakutenRankingDataByGenre, genreId);
  }
  console.log("End job:" + new Date().toLocaleString());
}

async function main(
  getRakutenRankingData: (genreOrKeyword: string, numberToday: number) => any,
  genreOrKeyword: string
) {
  const numberToday = getNumberToday();
  const elements = await getRakutenRankingData(genreOrKeyword, numberToday);
  await postRakutenRoom(elements);
  console.log("End job:" + new Date().toLocaleString());
}

const args = process.argv.slice(2);
const options = parseCommandLineArgs(args);
if (options.genre) {
  main(getRakutenRankingDataByGenre, options.genre);
} else if (options.keyword) {
  main(getRakutenRankingDataByKeyword, options.keyword);
} else {
  const job = new CronJob("0 0 * * * *", () => {
    console.log("Start job:" + new Date().toLocaleString());
    runJob();
  });
  job.start();
}
