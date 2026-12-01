/** ผู้เล่น 0 = ฝ่ายเดินก่อน (ขาว/แดง/ดำในหมากล้อม), 1 = ฝ่ายเดินทีหลัง */
export type Player = 0 | 1;

export type GameId =
  | 'checkers'
  | 'makruk'
  | 'chess'
  | 'xiangqi'
  | 'go'
  | 'makneeb'
  | 'othello';

export interface GameStatus {
  over: boolean;
  /** null = เสมอ (เมื่อ over = true) */
  winner: Player | null;
  /** เหตุผลจบเกม (ภาษาไทย) */
  reason?: string;
}

export interface GameOptions {
  /** ขนาดกระดานหมากล้อม */
  size?: 9 | 13 | 19;
}

/** ลักษณะการวาดกระดาน */
export interface BoardLayout {
  width: number;
  height: number;
  /** 'cells' = วางในช่อง, 'points' = วางบนจุดตัด (โกะ, หมากรุกจีน) */
  mode: 'cells' | 'points';
}

/** ข้อมูลหมากหนึ่งตัวสำหรับ UI */
export interface PieceView {
  owner: Player;
  kind: string;
}

export interface GameDef<S = any, M = any> {
  id: GameId;
  create(opts?: GameOptions): S;
  layout(s: S): BoardLayout;
  turn(s: S): Player;
  legalMoves(s: S): M[];
  /** ใช้กับตาเดินที่ถูกกติกาเท่านั้น (ตรวจด้วย legalMoves ก่อน) */
  apply(s: S, m: M): S;
  status(s: S): GameStatus;
  /** คีย์ไม่ซ้ำของตาเดิน ใช้เปรียบเทียบ/ซิงก์ */
  moveKey(m: M): string;
  /** ลำดับช่องที่ผู้ใช้คลิกเพื่อทำตาเดินนี้ ([] = ผ่านตา) */
  movePath(m: M): number[];
  /** ป้ายกำกับเมื่อมีหลายตาเดินที่ path เดียวกัน (เช่น โปรโมตเบี้ย) */
  variantLabel?(m: M): string;
  /** ช่องที่ถูกกินในตาเดินนี้ (ใช้ไฮไลต์วงแหวน) */
  captures(s: S, m: M): number[];
  pieceAt(s: S, idx: number): PieceView | null;
  /** ช่องขุนที่ถูกรุก (ถ้ามี) */
  checkSquare?(s: S): number | null;
  notation(before: S, m: M): string;
  evaluate(s: S, p: Player): number;
  /** บันทึกเกมรูปแบบมาตรฐาน */
  record(initial: S, moves: M[], opts?: GameOptions): { format: string; text: string };
  /** ข้อความแสดงสถานะเพิ่มเติม (เช่น การนับศักดิ์, คะแนนโกะ) */
  info?(s: S): string | null;
}

export const otherPlayer = (p: Player): Player => (p === 0 ? 1 : 0);
