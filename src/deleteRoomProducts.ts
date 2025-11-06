import puppeteer from "puppeteer";
import os from "os";
import { configManager } from './config';

interface DeleteOptions {
  deleteCount?: number; // 削除する商品数（指定しない場合は全て）
  onProgress?: (deleted: number, total: number) => void; // 進捗コールバック
}

const deleteRoomProducts = async (options: DeleteOptions = {}) => {
  console.log("商品削除を開始します: " + new Date().toLocaleString());

  const config = configManager.getConfig();
  const userId = config.rakuten.userId;
  const password = config.rakuten.userPassword;

  const headlessMode = config.puppeteer.headless ? "new" : false;
  console.log('Using headless mode:', headlessMode);

  const browser = await puppeteer.launch({
    headless: headlessMode
  });

  try {
    const page = await browser.newPage();
    const userAgent = getUserAgent();
    await page.setUserAgent(userAgent);

    // 楽天ROOMのトップページにアクセス（ログインページに自動リダイレクトされる）
    await page.goto("https://room.rakuten.co.jp/items", { waitUntil: 'networkidle2',timeout: 100000 });
    console.log("楽天ROOMにアクセスしました");

    // アカウント登録/ログインボタンをクリック
    console.log("ログイン処理を開始します");
    await page.waitForSelector("a.signUp-loginBtn", { visible: true });
    await page.click("a.signUp-loginBtn");
    console.log("ログインボタンをクリックしました");

    // ログイン処理 - Step 1: ユーザーID入力
    await page.waitForSelector("#user_id", { visible: true,timeout: 100000 });
    await page.type("#user_id", userId);

    // 次へボタンをクリック
    await page.waitForSelector("#cta001", { visible: true ,timeout: 100000});
    await page.click("#cta001");

    // Step 2: パスワード入力
    await page.waitForSelector("#password_current", { visible: true,timeout: 100000 });
    await page.type("#password_current", password);

    // 次へボタンをクリック
    await page.waitForSelector("#cta011", { visible: true,timeout: 100000 });
    await page.click("#cta011");

    // ログイン後のページ遷移を待つ
    await page.waitForNavigation({ waitUntil: 'networkidle2',timeout: 100000 });
    // await page.waitForSelector('.container--1S0QH', { visible: true, timeout: 100000 });
    console.log("ログインが完了しました")

    // メニューが表示されるまで待機
    await page.waitForSelector('ul.menu li.my-room a', { visible: true, timeout: 300000 });
    console.log("メニューが表示されました");

    // my ROOMリンク（ul.menuの4番目のli.my-room内のaタグ）をクリックしてマイページに移動
    const myRoomClicked = await page.evaluate(() => {
      const myRoomLink = document.querySelector('ul.menu li.my-room a') as HTMLElement;

      if (myRoomLink) {
        myRoomLink.click();
        return true;
      }

      return false;
    });

    if (!myRoomClicked) {
      throw new Error("my ROOMリンクが見つかりませんでした");
    }

    console.log("my ROOMボタンをクリックしました");
    await page.waitForNavigation({ waitUntil: 'networkidle2' ,timeout: 100000 });

    console.log("マイコレクションページに移動しました: " + page.url());

    // マイコレクションページのURLを保存（削除後に戻るため）
    const myCollectionUrl = page.url();

    // ページが読み込まれるまで待機
    await page.waitForTimeout(2000);

    // 削除対象の商品数を取得（実際のHTMLクラスを使用）
    const totalProducts = await page.evaluate(() => {
      const productElements = document.querySelectorAll('.container--JAywt.collect--3N1ip');
      return productElements.length;
    });

    console.log(`削除対象の商品数: ${totalProducts}件`);

    if (totalProducts === 0) {
      console.log("削除する商品がありません");
      await browser.close();
      return { deleted: 0, total: 0 };
    }

    const deleteCount = options.deleteCount || totalProducts;
    const actualDeleteCount = Math.min(deleteCount, totalProducts);
    console.log(`${actualDeleteCount}件の商品を削除します`);

    let deletedCount = 0;

    // 商品を1つずつ削除
    for (let i = 0; i < actualDeleteCount; i++) {
      try {
        console.log(`商品 ${i + 1}/${actualDeleteCount} を削除中...`);

        // 実際のHTMLに基づいた商品の選択
        // 商品のリンクをクリックして詳細ページに移動
        const productExists = await page.evaluate(() => {
          // 実際のHTMLでは .container--JAywt.collect--3N1ip が商品のコンテナ
          const productContainers = document.querySelectorAll('.container--JAywt.collect--3N1ip');
          if (productContainers.length === 0) return false;

          const firstProduct = productContainers[0];
          // 画像リンクが存在するか確認
          const linkElement = firstProduct.querySelector('a.link-image--2kguM');
          return !!linkElement;
        });

        if (!productExists) {
          console.log("商品が見つかりませんでした。スキップします。");
          continue;
        }

        // ナビゲーションとクリックを同時に待機
        await Promise.all([
          page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 100000 }),
          page.click('.container--JAywt.collect--3N1ip a.link-image--2kguM')
        ]);
        console.log(`商品詳細ページに移動しました: ${page.url()}`);

        // 詳細ページで削除ボタンを探す
        // aria-label="削除" を持つボタンを探す
        const deleteButtonExists = await page.evaluate(() => {
          const deleteButton = document.querySelector('button[aria-label="削除"]');
          if (deleteButton) return true;

          // フォールバック: テキストで「削除」を含むボタンを探す
          const allButtons = Array.from(document.querySelectorAll('button'));
          const deleteBtn = allButtons.find(btn => {
            const text = btn.textContent?.trim() || '';
            const ariaLabel = btn.getAttribute('aria-label') || '';
            return text === '削除' || ariaLabel === '削除';
          });

          return !!deleteBtn;
        });

        if (!deleteButtonExists) {
          console.log("削除ボタンが見つかりませんでした。スキップします。");
          // マイコレクションページに戻る
          await page.goto(myCollectionUrl, {
            waitUntil: 'networkidle2'
          });
          await page.waitForTimeout(2000);
          continue;
        }

        // ダイアログのハンドラーを設定（window.confirmなどのネイティブダイアログ用）
        page.once('dialog', async (dialog) => {
          console.log('ダイアログが表示されました:', dialog.message());
          await dialog.accept(); // OKをクリック
        });

        // 削除ボタンをクリック（ダイアログが表示される）
        await page.click('button[aria-label="削除"]');
        console.log("削除ボタンをクリックしました");
        await page.waitForTimeout(2000);

        deletedCount++;
        console.log(`商品を削除しました (${deletedCount}/${actualDeleteCount})`);

        // 進捗コールバック
        if (options.onProgress) {
          options.onProgress(deletedCount, actualDeleteCount);
        }

        // 削除後の待機
        await page.waitForTimeout(2000);

        // マイコレクションページに戻る
        const currentUrl = page.url();
        if (!currentUrl.includes('/items')) {
          await page.goto(myCollectionUrl, {
            waitUntil: 'networkidle2',timeout: 100000
          });
          await page.waitForTimeout(2000);
        }

      } catch (error) {
        console.error(`商品 ${i + 1} の削除中にエラーが発生しました:`, error);
        // エラーが発生しても続行
        try {
          await page.goto(myCollectionUrl, {
            waitUntil: 'networkidle2',timeout: 100000
          });
          await page.waitForTimeout(2000);
        } catch (navError) {
          console.error("ページの再読み込みに失敗しました:", navError);
        }
      }
    }

    console.log(`削除処理が完了しました: ${deletedCount}件を削除`);
    await browser.close();

    return { deleted: deletedCount, total: totalProducts };

  } catch (error) {
    console.error("削除処理中にエラーが発生しました:", error);
    await browser.close();
    throw error;
  }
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

export default deleteRoomProducts;
