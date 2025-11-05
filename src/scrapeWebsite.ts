import puppeteer from "puppeteer";
import os from "os";
import { generateProductDescription } from "./generateProductDescription";
import { configManager } from './config';
import StopController from './StopController';

const scrapeWebsite = async (
  url: string,
  catchcopy: string,
  itemName: string
) => {
  console.log("1:" + new Date().toLocaleString());

  const stopController = StopController.getInstance();

  // 停止要求チェック
  if (stopController.isStopRequested()) {
    console.log('投稿処理を停止します（scrapeWebsite開始時）');
    return false;
  }

  const config = configManager.getConfig();
  const userId = config.rakuten.userId;
  const password = config.rakuten.userPassword;

  console.log('Puppeteer config:', config.puppeteer);
  console.log('Headless setting:', config.puppeteer.headless);
  const headlessMode = config.puppeteer.headless ? "new" : false;
  console.log('Using headless mode:', headlessMode);

  const browser = await puppeteer.launch({ 
    headless: headlessMode 
  });
  const page = await browser.newPage();
  const userAgent = getUserAgent();
  await page.setUserAgent(userAgent);
  await page.goto(url);

  // ログイン処理 - Step 1: ユーザーID入力
  await page.waitForSelector("#user_id", { visible: true });
  await page.type("#user_id", userId);
  
  // 次へボタンをクリック
  await page.waitForSelector("#cta001", { visible: true });
  await page.click("#cta001");
  
  // Step 2: パスワード入力
  await page.waitForSelector("#password_current", { visible: true });
  await page.type("#password_current", password);
  
  // 次へボタンをクリック
  await page.waitForSelector("#cta011", { visible: true });
  await page.click("#cta011");

  // ログイン後のページ遷移を待つ
  await page.waitForSelector("#collect-content", {
    visible: true,
  });

  // 停止要求チェック
  if (stopController.isStopRequested()) {
    console.log('投稿処理を停止します（ログイン後）');
    await browser.close();
    return false;
  }

  // コレ！済みの場合は、処理を終了
  let modalElement = null;
  try {
    await page.waitForSelector(".modal-dialog-container", {
      visible: true,
      timeout: 500,
    });
    modalElement = await page.$(".modal-dialog-container");
  } catch (error) {}
  if (modalElement) {
    console.log("「すでにコレしている商品です」のため処理を終了");
    await browser.close();
    return false;
  }

  // 停止要求チェック
  if (stopController.isStopRequested()) {
    console.log('投稿処理を停止します（商品説明生成前）');
    await browser.close();
    return false;
  }

  // メッセージ取得
  const productDescription = await generateProductDescription(
    catchcopy,
    itemName
  );
  const productDescription500 = productDescription?.slice(0, 500) || "";
  console.log("2:" + new Date().toLocaleString());
  console.log(productDescription500);

  // 停止要求チェック
  if (stopController.isStopRequested()) {
    console.log('投稿処理を停止します（投稿前）');
    await browser.close();
    return false;
  }

  //　投稿処理
  await page.waitForSelector("#collect-content", {
    visible: true,
  });
  await page.click("#collect-content");
  await page.type("#collect-content", productDescription500, { delay: 10 });

  await page.waitForSelector("button", { visible: true });
  const buttonToClick = await page.$x("//button[contains(., '完了')]");

  if (buttonToClick.length > 0) {
    // @ts-ignore
    await buttonToClick[0].click();
    console.log("3:" + new Date().toLocaleString());
    await page.waitForTimeout(500);
  }

  await browser.close();

  return true;
};

const getUserAgent = (): string => {
  const platform = os.platform();
  switch (platform) {
    case "win32": // Windows
      return "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Safari/537.36";
    case "darwin": // macOS
      return "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36";
    case "linux": // Linux
      return "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Safari/537.36";
    default:
      return "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Safari/537.36";
  }
};

export default scrapeWebsite;
