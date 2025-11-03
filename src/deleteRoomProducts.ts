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

    // 楽天ROOMマイページにアクセス
    const myPageUrl = "https://room.rakuten.co.jp/mypage";
    await page.goto(myPageUrl, { waitUntil: 'networkidle2' });
    console.log("マイページにアクセスしました");

    // ログインが必要かチェック
    const needsLogin = await page.evaluate(() => {
      return document.querySelector("#user_id") !== null;
    });

    if (needsLogin) {
      console.log("ログイン処理を開始します");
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
      await page.waitForNavigation({ waitUntil: 'networkidle2' });
      console.log("ログインが完了しました");
    }

    // マイコレクションページに移動
    await page.goto("https://room.rakuten.co.jp/mypage/products", {
      waitUntil: 'networkidle2'
    });
    console.log("マイコレクションページに移動しました");

    // ページが読み込まれるまで待機
    await page.waitForTimeout(2000);

    // 削除対象の商品数を取得
    const totalProducts = await page.evaluate(() => {
      const productElements = document.querySelectorAll('[data-test-id="product-item"]');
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

        // 商品の削除メニューを開く（3点リーダーなどをクリック）
        const menuOpened = await page.evaluate(() => {
          const productItems = document.querySelectorAll('[data-test-id="product-item"]');
          if (productItems.length === 0) return false;

          const firstProduct = productItems[0];
          // 削除メニューボタンを探す（実装によって異なる可能性があります）
          const menuButton = firstProduct.querySelector('[data-test-id="product-menu-button"]') as HTMLElement
            || firstProduct.querySelector('.product-menu-button') as HTMLElement
            || firstProduct.querySelector('[aria-label="メニュー"]') as HTMLElement;

          if (menuButton) {
            menuButton.click();
            return true;
          }
          return false;
        });

        if (!menuOpened) {
          console.log("メニューボタンが見つかりません。別の方法を試します。");

          // 別のアプローチ: 商品を直接クリックして詳細ページから削除
          await page.evaluate(() => {
            const productItems = document.querySelectorAll('[data-test-id="product-item"]');
            if (productItems.length > 0) {
              const firstProduct = productItems[0] as HTMLElement;
              firstProduct.click();
            }
          });

          await page.waitForTimeout(1000);

          // 削除ボタンを探してクリック
          const deleteButtonClicked = await page.evaluate(() => {
            const deleteButtons = Array.from(document.querySelectorAll('button, a'))
              .filter(el => {
                const text = el.textContent?.trim() || '';
                return text.includes('削除') || text.includes('delete');
              });

            if (deleteButtons.length > 0) {
              (deleteButtons[0] as HTMLElement).click();
              return true;
            }
            return false;
          });

          if (!deleteButtonClicked) {
            console.log("削除ボタンが見つかりませんでした。スキップします。");
            // マイコレクションページに戻る
            await page.goto("https://room.rakuten.co.jp/mypage/products", {
              waitUntil: 'networkidle2'
            });
            continue;
          }
        } else {
          await page.waitForTimeout(500);

          // 削除オプションをクリック
          await page.evaluate(() => {
            const deleteOptions = Array.from(document.querySelectorAll('button, a, li'))
              .filter(el => {
                const text = el.textContent?.trim() || '';
                return text.includes('削除') || text.includes('delete');
              });

            if (deleteOptions.length > 0) {
              (deleteOptions[0] as HTMLElement).click();
            }
          });
        }

        await page.waitForTimeout(1000);

        // 確認ダイアログの「削除」ボタンをクリック
        const confirmDeleted = await page.evaluate(() => {
          const confirmButtons = Array.from(document.querySelectorAll('button'))
            .filter(el => {
              const text = el.textContent?.trim() || '';
              return text === '削除' || text === 'OK' || text === '確認';
            });

          if (confirmButtons.length > 0) {
            (confirmButtons[0] as HTMLElement).click();
            return true;
          }
          return false;
        });

        if (confirmDeleted) {
          deletedCount++;
          console.log(`商品を削除しました (${deletedCount}/${actualDeleteCount})`);

          // 進捗コールバック
          if (options.onProgress) {
            options.onProgress(deletedCount, actualDeleteCount);
          }
        } else {
          console.log("確認ボタンが見つかりませんでした");
        }

        // 削除後の待機
        await page.waitForTimeout(2000);

        // マイコレクションページに戻る（必要に応じて）
        const currentUrl = page.url();
        if (!currentUrl.includes('mypage/products')) {
          await page.goto("https://room.rakuten.co.jp/mypage/products", {
            waitUntil: 'networkidle2'
          });
        }

        // 次の削除のために少し待機
        await page.waitForTimeout(1000);

      } catch (error) {
        console.error(`商品 ${i + 1} の削除中にエラーが発生しました:`, error);
        // エラーが発生しても続行
        try {
          await page.goto("https://room.rakuten.co.jp/mypage/products", {
            waitUntil: 'networkidle2'
          });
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
