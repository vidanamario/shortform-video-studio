import React from 'react';
import { Composition } from 'remotion';
import { Video } from './Video.tsx';
import type { VideoProps } from './types.ts';
import { FPS } from './types.ts';
import { totalFrames } from './timing.ts';
import { sampleProject } from './sample.ts';

const defaultProps: VideoProps = { project: sampleProject, assetBase: '', sfxBase: '', width: 1080, height: 1920 };

export const Root: React.FC = () => (
  <Composition
    id="Video"
    component={Video}
    fps={FPS}
    width={1080}
    height={1920}
    durationInFrames={totalFrames(defaultProps.project.scenes)}
    defaultProps={defaultProps}
    calculateMetadata={({ props }) => ({
      durationInFrames: totalFrames(props.project.scenes),
      width: props.width,
      height: props.height,
    })}
  />
);
