import {describe, expect, it} from 'vitest';
import {
  COMMERCIAL_MODEL_REGISTRY,
  DeviceCapabilities,
  RESTRICTED_MODELS,
  selectModelPlan,
} from '../../src/engine/modelRouter';

const DESKTOP_WEBGPU: DeviceCapabilities = {
  hasWebGpu: true,
  webGpuAdapterName: 'Mock GPU',
  deviceMemoryGb: 8,
  hardwareConcurrency: 8,
  isMobile: false,
  crossOriginIsolated: true,
  lowMemory: false,
  canRunHeavyFp16: true,
};

const MOBILE_LOW_MEM: DeviceCapabilities = {
  hasWebGpu: false,
  webGpuAdapterName: null,
  deviceMemoryGb: 4,
  hardwareConcurrency: 4,
  isMobile: true,
  crossOriginIsolated: false,
  lowMemory: true,
  canRunHeavyFp16: false,
};

describe('modelRouter', () => {
  it('registers exclusively commercially licensed MIT or Apache-2.0 models', () => {
    const models = Object.values(COMMERCIAL_MODEL_REGISTRY);
    expect(models.length).toBeGreaterThanOrEqual(4);
    for (const model of models) {
      expect(['Apache-2.0', 'MIT']).toContain(model.license);
      expect(model.commercialUseAllowed).toBe(true);
    }
    expect(RESTRICTED_MODELS.some((m) => m.name.includes('RMBG 3.0'))).toBe(true);
    expect(RESTRICTED_MODELS.some((m) => m.name.includes('imgly'))).toBe(true);
  });

  it('routes complex desktop WebGPU scenes to BiRefNet Lite (MIT)', () => {
    const plan = selectModelPlan({
      routingMode: 'auto',
      imageWidth: 1600,
      imageHeight: 1200,
      hasHumanSubject: false,
      categoryHint: 'complex',
      capabilities: DESKTOP_WEBGPU,
    });
    expect(plan.primaryModel.id).toBe('birefnet-lite-512');
    expect(plan.primaryModel.license).toBe('MIT');
    expect(plan.preferredBackend).toBe('webgpu');
    expect(plan.fallbackBackend).toBe('wasm');
  });

  it('keeps auto portraits on a single warm session and enables MODNet + ROI in quality mode', () => {
    const autoPlan = selectModelPlan({
      routingMode: 'auto',
      imageWidth: 1200,
      imageHeight: 1600,
      hasHumanSubject: true,
      categoryHint: 'portrait',
      capabilities: DESKTOP_WEBGPU,
    });
    expect(autoPlan.primaryModel.id).toBe('ormbg-quantized');
    expect(autoPlan.secondaryPortraitRefiner).toBeNull();
    expect(autoPlan.runRoiPass).toBe(false);

    const qualityPlan = selectModelPlan({
      routingMode: 'quality',
      imageWidth: 1200,
      imageHeight: 1600,
      hasHumanSubject: true,
      categoryHint: 'portrait',
      capabilities: DESKTOP_WEBGPU,
    });
    expect(qualityPlan.primaryModel.id).toBe('ormbg-fp16');
    expect(qualityPlan.secondaryPortraitRefiner?.id).toBe('modnet-portrait');
    expect(qualityPlan.runRoiPass).toBe(true);
  });

  it('keeps mobile low-memory devices on quantized WASM with honest disclosure in quality mode', () => {
    const plan = selectModelPlan({
      routingMode: 'quality',
      imageWidth: 1200,
      imageHeight: 1200,
      hasHumanSubject: false,
      categoryHint: 'object',
      capabilities: MOBILE_LOW_MEM,
    });
    expect(plan.primaryModel.id).toBe('ormbg-quantized');
    expect(plan.preferredBackend).toBe('wasm');
    expect(plan.disclosureNote).toBeTruthy();
  });

  it('uses WebGPU on supported mobile devices while retaining a memory-safe model', () => {
    const mobileGpu: DeviceCapabilities = {
      ...MOBILE_LOW_MEM,
      hasWebGpu: true,
      webGpuAdapterName: 'Mobile GPU',
    };
    const plan = selectModelPlan({
      routingMode: 'auto',
      imageWidth: 1080,
      imageHeight: 1920,
      hasHumanSubject: false,
      categoryHint: 'product',
      capabilities: mobileGpu,
    });
    expect(plan.primaryModel.id).toBe('ormbg-quantized');
    expect(plan.preferredBackend).toBe('webgpu');
  });

  it('honors manual model selection and warns when device memory is below recommended', () => {
    const plan = selectModelPlan({
      routingMode: 'manual',
      manualModelId: 'ormbg-fp16',
      imageWidth: 1024,
      imageHeight: 1024,
      hasHumanSubject: false,
      categoryHint: 'auto',
      capabilities: MOBILE_LOW_MEM,
    });
    expect(plan.primaryModel.id).toBe('ormbg-fp16');
    expect(plan.disclosureNote).toContain('memory');
    expect(plan.fallbackModel.id).toBe('ormbg-quantized');
  });
  it('uses the upstream ORMBG RGB 0..1 input range and reference min-max matte normalization', () => {
    const ormbg = COMMERCIAL_MODEL_REGISTRY['ormbg-quantized'];
    expect(ormbg.normMean).toEqual([0, 0, 0]);
    expect(ormbg.normStd).toEqual([255, 255, 255]);
    expect(ormbg.outputPostprocess).toBe('min-max');
    expect(COMMERCIAL_MODEL_REGISTRY['ormbg-fp16'].outputPostprocess).toBe('min-max');
  });

  it('uses ImageNet-normalized sigmoid output for BiRefNet and probability auto-detection for MODNet', () => {
    expect(COMMERCIAL_MODEL_REGISTRY['birefnet-lite-512'].outputPostprocess).toBe('sigmoid');
    expect(COMMERCIAL_MODEL_REGISTRY['modnet-portrait'].outputPostprocess).toBe('auto');
  });

  it('routes known product and animal cutouts to BiRefNet on capable WebGPU devices', () => {
    for (const categoryHint of ['product', 'animal', 'object'] as const) {
      const plan = selectModelPlan({
        routingMode: 'auto',
        imageWidth: 1400,
        imageHeight: 1000,
        hasHumanSubject: false,
        categoryHint,
        capabilities: DESKTOP_WEBGPU,
      });
      expect(plan.primaryModel.id).toBe('birefnet-lite-512');
    }
  });

  it('keeps the lightweight ORMBG fallback explicit on devices that cannot run BiRefNet', () => {
    const plan = selectModelPlan({
      routingMode: 'auto',
      imageWidth: 1200,
      imageHeight: 900,
      hasHumanSubject: false,
      categoryHint: 'product',
      capabilities: MOBILE_LOW_MEM,
    });
    expect(plan.primaryModel.id).toBe('ormbg-quantized');
    expect(plan.disclosureNote).toContain('portrait-focused');
  });

});
