import { JobStage, JobStatus } from '@shorts-capture/shared';
import type { JobDto } from '@shorts-capture/shared';

import { Spinner } from './Spinner';

const STAGE_LABELS: Record<JobStage, string> = {
  [JobStage.LoadInput]: 'Loading video',
  [JobStage.AudioExtraction]: 'Extracting audio',
  [JobStage.Transcription]: 'Transcribing speech',
  [JobStage.Segmentation]: 'Segmenting transcript',
  [JobStage.Scoring]: 'Scoring segments',
  [JobStage.LlmRerank]: 'Ranking clips (AI)',
  [JobStage.CandidateSelection]: 'Selecting clips',
  [JobStage.ClipRendering]: 'Rendering clips',
  [JobStage.SubtitleGeneration]: 'Generating subtitles',
  [JobStage.OutputPersistence]: 'Saving results',
  [JobStage.Finalizing]: 'Finalizing',
};

const STAGE_ORDER: JobStage[] = [
  JobStage.LoadInput,
  JobStage.AudioExtraction,
  JobStage.Transcription,
  JobStage.Segmentation,
  JobStage.Scoring,
  JobStage.LlmRerank,
  JobStage.CandidateSelection,
  JobStage.ClipRendering,
  JobStage.SubtitleGeneration,
  JobStage.OutputPersistence,
  JobStage.Finalizing,
];

type StageStatus = 'pending' | 'active' | 'completed' | 'failed';

function getStageStatus(stage: JobStage, job: JobDto): StageStatus {
  if (job.status === JobStatus.Completed) return 'completed';

  const currentIdx = job.currentStage ? STAGE_ORDER.indexOf(job.currentStage) : -1;
  const stageIdx = STAGE_ORDER.indexOf(stage);

  if (job.status === JobStatus.Failed && stage === job.currentStage) return 'failed';
  if (stageIdx < currentIdx) return 'completed';
  if (stage === job.currentStage) return 'active';
  return 'pending';
}

function StageDot({ status }: { status: StageStatus }) {
  if (status === 'completed') {
    return <span className={`pipeline__dot pipeline__dot--completed`}>✓</span>;
  }
  if (status === 'active') {
    return (
      <span className={`pipeline__dot pipeline__dot--active`}>
        <Spinner size="sm" variant="light" />
      </span>
    );
  }
  if (status === 'failed') {
    return <span className={`pipeline__dot pipeline__dot--failed`}>✗</span>;
  }
  return <span className={`pipeline__dot pipeline__dot--pending`} />;
}

interface ProgressTimelineProps {
  job: JobDto;
}

export function ProgressTimeline({ job }: ProgressTimelineProps) {
  return (
    <div className="pipeline">
      {STAGE_ORDER.map((stage) => {
        const status = getStageStatus(stage, job);
        return (
          <div key={stage} className="pipeline__stage">
            <StageDot status={status} />
            <span className={`pipeline__label pipeline__label--${status}`}>
              {STAGE_LABELS[stage]}
            </span>
          </div>
        );
      })}
    </div>
  );
}
