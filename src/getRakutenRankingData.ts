import axios from "axios";
import { configManager } from './config';

export async function getRakutenRankingDataByGenre(
  genreId: string,
  page: number
) {
  const config = configManager.getConfig();
  const RAKUTEN_RANKING_URL = `https://app.rakuten.co.jp/services/api/IchibaItem/Ranking/20220601?genreId=${genreId}&page=${page}`;

  try {
    const response = await axios.get(RAKUTEN_RANKING_URL, {
      params: {
        applicationId: config.rakuten.apiKey,
      },
      timeout: 10000, // 10秒タイムアウト
    });

    // 21件目まで返す.
    // return response.data.Items.slice(0, 21);
    return response.data.Items;
  } catch (error: any) {
    console.error(`楽天API呼び出しエラー (genreId: ${genreId}, page: ${page}):`, error.message);
    
    // ECONNRESET や接続エラーの場合は空配列を返す
    if (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT') {
      console.log('接続エラーのため空の結果を返します');
      return [];
    }
    
    throw error; // その他のエラーは再スロー
  }
}

export const getRakutenRankingDataByKeyword = async (
  keyword: string,
  page: number
) => {
  const config = configManager.getConfig();
  const RAKUTEN_SEARCH_URL = `https://app.rakuten.co.jp/services/api/IchibaItem/Search/20220601?format=json&availability=1&orFlag=0&keyword=${keyword}&page=${page}`;

  try {
    const response = await axios.get(RAKUTEN_SEARCH_URL, {
      params: {
        applicationId: config.rakuten.apiKey,
      },
      timeout: 10000, // 10秒タイムアウト
    });

    return response.data.Items;
  } catch (error: any) {
    console.error(`楽天API検索エラー (keyword: ${keyword}, page: ${page}):`, error.message);
    
    // ECONNRESET や接続エラーの場合は空配列を返す
    if (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT') {
      console.log('接続エラーのため空の結果を返します');
      return [];
    }
    
    throw error; // その他のエラーは再スロー
  }
};
