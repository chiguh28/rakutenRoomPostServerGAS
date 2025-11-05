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

        // 実際のHTMLに基づいた商品の選択
        // 商品のリンクをクリックして詳細ページに移動
        const productClicked = await page.evaluate(() => {
          // 実際のHTMLでは .container--JAywt.collect--3N1ip が商品のコンテナ
          const productContainers = document.querySelectorAll('.container--JAywt.collect--3N1ip');
          if (productContainers.length === 0) return false;

          const firstProduct = productContainers[0];
          // 画像リンクをクリック
          const linkElement = firstProduct.querySelector('.link-image--2kguM') as HTMLElement;

          if (linkElement) {
            linkElement.click();
            return true;
          }
          return false;
        });

        if (!productClicked) {
          console.log("商品が見つかりませんでした。スキップします。");
          continue;
        }

        // 詳細ページの読み込みを待つ
        await page.waitForTimeout(2000);
        console.log(`商品詳細ページに移動しました: ${page.url()}`);

        // 詳細ページで削除ボタンを探す
        const deleteButtonFound = await page.evaluate(() => {
          // 削除ボタンを探す（テキストに「削除」が含まれるボタンやリンク）
          const allElements = Array.from(document.querySelectorAll('button, a, div[role="button"]'));
          const deleteButton = allElements.find(el => {
            const text = el.textContent?.trim() || '';
            return text.includes('削除') || text === 'delete' || text === 'Delete';
          }) as HTMLElement;

          if (deleteButton) {
            deleteButton.click();
            return true;
          }
          return false;
        });

        if (!deleteButtonFound) {
          console.log("削除ボタンが見つかりませんでした。メニューを探します...");

          // メニューボタン（三点リーダーなど）を探す
          const menuFound = await page.evaluate(() => {
            const menuButtons = Array.from(document.querySelectorAll('button, div[role="button"], a'));
            const menuButton = menuButtons.find(el => {
              const ariaLabel = el.getAttribute('aria-label') || '';
              const text = el.textContent?.trim() || '';
              return ariaLabel.includes('メニュー') || ariaLabel.includes('menu') ||
                     text === '⋮' || text === '…' || text === '︙';
            }) as HTMLElement;

            if (menuButton) {
              menuButton.click();
              return true;
            }
            return false;
          });

          if (menuFound) {
            await page.waitForTimeout(500);

            // メニューから削除オプションを探す
            await page.evaluate(() => {
              const allElements = Array.from(document.querySelectorAll('button, a, li, div[role="button"]'));
              const deleteOption = allElements.find(el => {
                const text = el.textContent?.trim() || '';
                return text.includes('削除') || text === 'delete' || text === 'Delete';
              }) as HTMLElement;

              if (deleteOption) {
                deleteOption.click();
              }
            });
          }
        }

        await page.waitForTimeout(1000);

        // 確認ダイアログの「削除」ボタンをクリック
        const confirmDeleted = await page.evaluate(() => {
          const allButtons = Array.from(document.querySelectorAll('button, div[role="button"]'));
          const confirmButton = allButtons.find(el => {
            const text = el.textContent?.trim() || '';
            return text === '削除' || text === 'OK' || text === '確認' || text === 'はい' || text === 'Delete';
          }) as HTMLElement;

          if (confirmButton) {
            confirmButton.click();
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

        // マイコレクションページに戻る
        const currentUrl = page.url();
        if (!currentUrl.includes('mypage/products')) {
          await page.goto("https://room.rakuten.co.jp/mypage/products", {
            waitUntil: 'networkidle2'
          });
          await page.waitForTimeout(2000);
        }

      } catch (error) {
        console.error(`商品 ${i + 1} の削除中にエラーが発生しました:`, error);
        // エラーが発生しても続行
        try {
          await page.goto("https://room.rakuten.co.jp/mypage/products", {
            waitUntil: 'networkidle2'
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
