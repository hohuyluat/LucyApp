export type QuestionType = "MEANING" | "REVERSE" | "LISTEN" | "SPELL" | "CLOZE" | "BLOCKS" | "MATCH" | "AUDIO_PICK" | "REPLY";

export interface Question {
  /** ổn định: "{stage}:{word_id}:{type}" */
  qid: string;
  type: QuestionType;
  word_id: string;
  stage_idx: number;
  /** từ ôn SRS (không thuộc bài này) */
  is_review: boolean;
  /** nội dung hiển thị (tùy loại) */
  prompt: {
    /** MEANING: từ cần chọn nghĩa · LISTEN/SPELL: từ để đọc (TTS) */
    word?: string;
    /** REVERSE/SPELL: nghĩa tiếng Việt cần tìm từ */
    meaning?: string;
    sentence?: string;
    /** CLOZE/BLOCKS: bản dịch tiếng Việt của câu — gợi ý chống đáp án mơ hồ */
    sentence_vi?: string;
    question?: string;
    example_en?: string;
    tokens?: string[];
    grammar_note?: string | null;
    /** SPELL: các chữ cái đã xáo */
    letters?: string[];
    /** MATCH: hai cột đã xáo độc lập */
    left?: string[];
    right?: string[];
  };
  /** MEANING/REVERSE/LISTEN/CLOZE/REPLY: chuỗi lựa chọn; AUDIO_PICK: word_id; BLOCKS/SPELL/MATCH: không dùng */
  options: string[];
  /** AUDIO_PICK: thông tin hiển thị cho từng option (word_id → hình) */
  option_labels?: Record<string, string>;
  /**
   * Đáp án đúng. MEANING: meaning_vi; REVERSE/LISTEN: từ; AUDIO_PICK: word_id; BLOCKS: câu đúng thứ tự;
   * SPELL: từ viết thường; MATCH: các cặp "en=vi" sắp xếp rồi nối bằng "|" (xem canonicalMatch)
   */
  answer: string;
  explanation: string;
}

/** Các loại câu hỏi có đúng một từ làm đáp án (tính vào SRS theo từ). MATCH gom nhiều từ nên không tính. */
export const isPerWordQuestion = (type: QuestionType): boolean => type !== "MATCH";
