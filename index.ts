#!/usr/bin/env node

import { CronJob } from "cron";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
dotenv.config();

import parseCommandLineArgs from "./src/parseCommandLineArgs";
import StopController from "./src/StopController";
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
  const stopController = StopController.getInstance();

  // Web UIで設定されたスケジュール設定をチェック
  const scheduleConfig = loadScheduleConfig();

  if (scheduleConfig && !scheduleConfig.enabled) {
    console.log("スケジュール実行が無効になっています");
    return;
  }

  // 停止要求チェック
  if (stopController.isStopRequested()) {
    console.log("停止要求があるため、ジョブを実行しません");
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
    // 停止要求チェック
    if (stopController.isStopRequested()) {
      console.log("停止要求があるため、残りのジャンル処理を中止します");
      break;
    }

    try {
      await main(getRakutenRankingDataByGenre, genreId);
    } catch (error) {
      console.error(`ジャンル ${genreId} の処理でエラーが発生しました:`, error);
      console.log('他のジャンルの処理を続行します');
    }
  }
  console.log("End job:" + new Date().toLocaleString());
}

async function main(
  getRakutenRankingData: (genreOrKeyword: string, numberToday: number) => any,
  genreOrKeyword: string
) {
  const stopController = StopController.getInstance();
  stopController.reset(); // 実行開始時にリセット

  try {
    const numberToday = getNumberToday();
    const elements = await getRakutenRankingData(genreOrKeyword, numberToday);

    if (elements && elements.length > 0) {
      await postRakutenRoom(elements);

      if (stopController.isStopRequested()) {
        console.log(`${genreOrKeyword} の処理中に停止要求を受信しました`);
        process.exit(0);
      }

      console.log(`${genreOrKeyword} の処理が完了しました: ${new Date().toLocaleString()}`);
    } else {
      console.log(`${genreOrKeyword} の商品データが取得できませんでした`);
    }
  } catch (error) {
    console.error(`${genreOrKeyword} の処理中にエラーが発生しました:`, error);
    throw error; // runJob内でキャッチされる
  }
}

const args = process.argv.slice(2);
const options = parseCommandLineArgs(args);
if (options.genre) {
  main(getRakutenRankingDataByGenre, options.genre).catch(error => {
    console.error("手動実行でエラーが発生しました:", error);
    process.exit(1);
  });
} else if (options.keyword) {
  main(getRakutenRankingDataByKeyword, options.keyword).catch(error => {
    console.error("手動実行でエラーが発生しました:", error);
    process.exit(1);
  });
} else {
  const job = new CronJob("0 0 * * * *", async () => {
    console.log("Start job:" + new Date().toLocaleString());
    try {
      await runJob();
    } catch (error) {
      console.error("自動実行中にエラーが発生しましたが、次回の実行は継続されます:", error);
    }
  });
  job.start();
}
