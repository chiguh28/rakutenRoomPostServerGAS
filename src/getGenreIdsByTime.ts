type Genres = {
  [key in number]: string[];
};

const genres: Genres = {
  "9": [
    "564500"
  ],
  "10": [
    "100026"
  ],
  "11": [
    "216131"
  ],
  "12": [
    "100371"
  ],
  "13": [
    "100026"
  ],
  "14": [
    "216129"
  ],
  "15": [
    "100533"
  ],
  "16": [
    "551167"
  ],
  "17": [
    "100804"
  ],
  "18": [
    "558944"
  ],
  "19": [
    "100939"
  ],
  "20": [
    "100433"
  ],
  "21": [
    "100026"
  ]
};

const getGenreIdsByTime = (hour: number): string[] => {
  return genres[hour] || [];
};

export default getGenreIdsByTime;
