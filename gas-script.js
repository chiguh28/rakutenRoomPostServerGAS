/**
 * 楽天ROOM自動投稿・削除スクリプト
 * 
 * 設定方法:
 * 1. このスクリプトをスプレッドシートの「拡張機能」>「Apps Script」に貼り付けてください。
 * 2. SERVER_URL をあなたのRender.comのURLに変更してください。
 * 3. API_KEY を設定してください（サーバー側で設定している場合）。
 */

// サーバーのURL (末尾の / は不要)
const SERVER_URL = 'https://your-app-name.onrender.com';
// APIキー (サーバー側の .env で RAKUTEN_API_KEY を設定している場合はここに記述)
const API_KEY = 'your-api-key';

/**
 * 商品投稿を実行する関数
 * 設定シートのB1セルの回数分、繰り返し実行します。
 */
function postProducts() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const configSheet = ss.getSheetByName('設定');

    if (!configSheet) {
        Browser.msgBox('「設定」シートが見つかりません。');
        return;
    }

    // 設定値の取得
    const loopCount = configSheet.getRange('B1').getValue();
    const waitMinutes = configSheet.getRange('B2').getValue();
    const dataSheetName = configSheet.getRange('B5').getValue();

    if (typeof loopCount !== 'number' || loopCount <= 0) {
        Browser.msgBox('設定シートのB1セルに有効な繰り返し回数を入力してください。');
        return;
    }

    if (typeof waitMinutes !== 'number' || waitMinutes < 0) {
        Browser.msgBox('設定シートのB2セルに有効な待機時間(分)を入力してください。');
        return;
    }

    if (!dataSheetName) {
        Browser.msgBox('設定シートのB5セルに投稿データシート名を入力してください。');
        return;
    }

    const dataSheet = ss.getSheetByName(dataSheetName);
    if (!dataSheet) {
        Browser.msgBox(`シート「${dataSheetName}」が見つかりません。`);
        return;
    }

    let processedCount = 0;

    // データ範囲を取得 (2行目から最終行まで)
    const lastRow = dataSheet.getLastRow();
    if (lastRow < 2) {
        Browser.msgBox('投稿するデータがありません。');
        return;
    }

    // データを一括取得して処理対象を探す
    // A:投稿URL, B:設定(無視), C:投稿文章, D:結果URL, E:日付
    const dataRange = dataSheet.getRange(2, 1, lastRow - 1, 5);
    const data = dataRange.getValues();

    for (let i = 0; i < data.length; i++) {
        // 指定回数に達したら終了
        if (processedCount >= loopCount) break;

        const row = data[i];
        const postUrl = row[0]; // A列
        const postText = row[2]; // C列
        const resultUrl = row[3]; // D列

        // URLとテキストがあり、まだ投稿されていない(D列が空)行を対象とする
        if (postUrl && postText && !resultUrl) {
            const rowIndex = i + 2; // 実際の行番号

            try {
                // サーバーにリクエスト送信
                const response = sendPostRequest(postUrl, postText);

                if (response && response.success) {
                    // 結果を書き込み
                    const postedUrl = response.postedUrl;
                    const now = new Date();

                    dataSheet.getRange(rowIndex, 4).setValue(postedUrl); // D列
                    dataSheet.getRange(rowIndex, 5).setValue(now); // E列

                    processedCount++;

                    // 待機 (最後の処理の後は待機しない)
                    if (processedCount < loopCount) {
                        Utilities.sleep(waitMinutes * 60 * 1000);
                    }
                } else {
                    Logger.log(`行 ${rowIndex} の投稿に失敗しました: ${response ? response.error : 'Unknown error'}`);
                }
            } catch (e) {
                Logger.log(`行 ${rowIndex} の処理中にエラーが発生しました: ${e}`);
            }
        }
    }

    Browser.msgBox(`${processedCount}件の投稿処理が完了しました。`);
}

/**
 * 商品削除を実行する関数
 * 設定シートのB3セルの回数分、繰り返し実行します。
 */
function deleteProducts() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const configSheet = ss.getSheetByName('設定');

    if (!configSheet) {
        Browser.msgBox('「設定」シートが見つかりません。');
        return;
    }

    // 設定値の取得
    const loopCount = configSheet.getRange('B3').getValue();
    const waitMinutes = configSheet.getRange('B4').getValue();
    const dataSheetName = configSheet.getRange('B5').getValue();

    if (typeof loopCount !== 'number' || loopCount <= 0) {
        Browser.msgBox('設定シートのB3セルに有効な繰り返し回数を入力してください。');
        return;
    }

    if (typeof waitMinutes !== 'number' || waitMinutes < 0) {
        Browser.msgBox('設定シートのB4セルに有効な待機時間(分)を入力してください。');
        return;
    }

    if (!dataSheetName) {
        Browser.msgBox('設定シートのB5セルにデータシート名を入力してください。');
        return;
    }

    const dataSheet = ss.getSheetByName(dataSheetName);
    if (!dataSheet) {
        Browser.msgBox(`シート「${dataSheetName}」が見つかりません。`);
        return;
    }

    let processedCount = 0;

    // データ範囲を取得
    const lastRow = dataSheet.getLastRow();
    if (lastRow < 2) {
        Browser.msgBox('削除するデータがありません。');
        return;
    }

    // F列(削除対象フラグ)とD列(商品URL)を確認
    const dataRange = dataSheet.getRange(2, 1, lastRow - 1, 6); // A~F
    const data = dataRange.getValues();

    for (let i = 0; i < data.length; i++) {
        if (processedCount >= loopCount) break;

        const row = data[i];
        const productUrl = row[3]; // D列
        const deleteFlag = row[5]; // F列

        // F列に「削除対象」とあり、D列にURLがある場合
        if (deleteFlag === '削除対象' && productUrl) {
            const rowIndex = i + 2;

            try {
                // サーバーにリクエスト送信
                const response = sendDeleteRequest(productUrl);

                if (response && response.success) {
                    // 削除完了のマーク (F列を「削除済み」に変更)
                    dataSheet.getRange(rowIndex, 6).setValue('削除済み');

                    processedCount++;

                    if (processedCount < loopCount) {
                        Utilities.sleep(waitMinutes * 60 * 1000);
                    }
                } else {
                    Logger.log(`行 ${rowIndex} の削除に失敗しました: ${response ? response.error : 'Unknown error'}`);
                }
            } catch (e) {
                Logger.log(`行 ${rowIndex} の処理中にエラーが発生しました: ${e}`);
            }
        }
    }

    Browser.msgBox(`${processedCount}件の削除処理が完了しました。`);
}

/**
 * 投稿リクエストを送信
 */
function sendPostRequest(url, text) {
    const endpoint = `${SERVER_URL}/api/gas/post`;

    const payload = {
        url: url,
        text: text
    };

    const options = {
        method: 'post',
        contentType: 'application/json',
        headers: {
            'x-api-key': API_KEY
        },
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
    };

    try {
        const response = UrlFetchApp.fetch(endpoint, options);
        const json = JSON.parse(response.getContentText());
        return json;
    } catch (e) {
        Logger.log('API Request Error: ' + e);
        return null;
    }
}

/**
 * 削除リクエストを送信
 */
function sendDeleteRequest(productUrl) {
    const endpoint = `${SERVER_URL}/api/gas/delete`;

    const payload = {
        productUrl: productUrl
    };

    const options = {
        method: 'post',
        contentType: 'application/json',
        headers: {
            'x-api-key': API_KEY
        },
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
    };

    try {
        const response = UrlFetchApp.fetch(endpoint, options);
        const json = JSON.parse(response.getContentText());
        return json;
    } catch (e) {
        Logger.log('API Request Error: ' + e);
        return null;
    }
}

/**
 * メニューを追加
 */
function onOpen() {
    const ui = SpreadsheetApp.getUi();
    ui.createMenu('楽天ROOM自動化')
        .addItem('商品投稿を実行', 'postProducts')
        .addItem('商品削除を実行', 'deleteProducts')
        .addToUi();
}
