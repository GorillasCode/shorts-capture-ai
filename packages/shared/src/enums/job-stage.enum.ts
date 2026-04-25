/**
 * Tracks which pipeline stage the worker is currently executing.
 * Used for granular status reporting to the frontend.
 */
export enum JobStage {
  LoadInput = 'load_input',
  AudioExtraction = 'audio_extraction',
  Transcription = 'transcription',
  Segmentation = 'segmentation',
  Scoring = 'scoring',
  LlmRerank = 'llm_rerank',
  CandidateSelection = 'candidate_selection',
  ClipRendering = 'clip_rendering',
  SubtitleGeneration = 'subtitle_generation',
  OutputPersistence = 'output_persistence',
  Finalizing = 'finalizing',
}
