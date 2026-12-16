declare module 'onnxruntime-web' {
  export interface OrtEnv {
    logLevel?: 'verbose' | 'info' | 'warning' | 'error' | 'fatal';
    debug?: boolean;
    wasm?: {
      numThreads?: number;
      proxy?: boolean;
    };
  }

  export interface OrtInferenceSessionConstructor {
    create?: ((...args: unknown[]) => Promise<unknown>) & {
      __pixelStudioSeverityPatched?: boolean;
    };
  }

  export interface OrtNamespace {
    env?: OrtEnv;
    InferenceSession?: OrtInferenceSessionConstructor;
  }

  const ortDefault: OrtNamespace;
  export default ortDefault;
}

declare module 'onnxruntime-web/webgpu' {
  import type {OrtNamespace} from 'onnxruntime-web';

  const ortWebGpuDefault: OrtNamespace;
  export default ortWebGpuDefault;
}
