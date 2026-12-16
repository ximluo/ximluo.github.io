/** What scripts/clips.ts writes beside each clip (src/assets/clips/<id>.json). Shared by the clip tool
    and the site. */
export interface ClipData {
  readonly width: number
  readonly height: number
  readonly duration: number
  /** The codecs parameter of each file's MIME type. */
  readonly codecs: { readonly av1: string; readonly h264: string }
}
