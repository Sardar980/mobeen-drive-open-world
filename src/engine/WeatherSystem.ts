import * as THREE from 'three';
import { TimeOfDay, WeatherType } from '../types/game';
import { GraphicsConfig } from './GraphicsProfile';

export class WeatherSystem {
  public weather: WeatherType = 'clear';
  public timeOfDay: TimeOfDay = 'day';

  public sunLight: THREE.DirectionalLight;
  public hemiLight: THREE.HemisphereLight;
  public ambientLight: THREE.AmbientLight;
  public skyColor = new THREE.Color(0x74b9ff);
  public sunDirection = new THREE.Vector3(0.45, 0.8, 0.35);

  private particleSystem: THREE.Points | null = null;
  private particleCount = 600;
  private scene: THREE.Scene;
  private lightningTimer = 0;
  private flashIntensity = 0;

  constructor(scene: THREE.Scene, config: GraphicsConfig) {
    this.scene = scene;
    this.particleCount = config.weatherParticles;

    this.sunLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
    this.sunLight.position.set(120, 180, 90);
    this.sunLight.castShadow = config.shadowsEnabled;
    this.sunLight.shadow.mapSize.set(config.shadowMapSize, config.shadowMapSize);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    const d = 95;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0006;

    this.hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x3b4252, 0.85);
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.25);

    scene.add(this.sunLight, this.sunLight.target, this.hemiLight, this.ambientLight);
    this.rebuildParticles(config.weatherParticles);
    this.applyEnvironment();
  }

  public setConfig(config: GraphicsConfig): void {
    this.sunLight.castShadow = config.shadowsEnabled;
    this.sunLight.shadow.mapSize.set(config.shadowMapSize, config.shadowMapSize);
    if (config.weatherParticles !== this.particleCount) {
      this.rebuildParticles(config.weatherParticles);
    }
    this.applyEnvironment();
  }

  public setWeather(weather: WeatherType, timeOfDay?: TimeOfDay): void {
    this.weather = weather;
    if (timeOfDay) this.timeOfDay = timeOfDay;
    this.applyEnvironment();
  }

  public setTimeOfDay(timeOfDay: TimeOfDay): void {
    this.timeOfDay = timeOfDay;
    this.applyEnvironment();
  }

  public getNightFactor(): number {
    if (this.timeOfDay === 'night') return 1.0;
    if (this.timeOfDay === 'sunset' || this.timeOfDay === 'sunrise') return 0.45;
    return 0.0;
  }

  public getWetness(): number {
    if (this.weather === 'heavy_rain' || this.weather === 'storm') return 1.0;
    if (this.weather === 'rain') return 0.72;
    if (this.weather === 'snow') return 0.35;
    return 0.0;
  }

  private rebuildParticles(count: number): void {
    this.particleCount = count;
    if (this.particleSystem) {
      this.scene.remove(this.particleSystem);
      this.particleSystem.geometry.dispose();
      (this.particleSystem.material as THREE.Material).dispose();
    }
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 90;
      positions[i * 3 + 1] = Math.random() * 45;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xdbeafe,
      size: 0.35,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    });
    this.particleSystem = new THREE.Points(geo, mat);
    this.particleSystem.frustumCulled = false;
    this.scene.add(this.particleSystem);
  }

  private applyEnvironment(): void {
    const timePresets: Record<
      TimeOfDay,
      { sky: number; fog: number; sunColor: number; sunInt: number; hemiInt: number; sunPos: [number, number, number] }
    > = {
      sunrise: { sky: 0xfb923c, fog: 0xfdba74, sunColor: 0xffb366, sunInt: 1.85, hemiInt: 0.72, sunPos: [160, 48, 80] },
      day: { sky: 0x60a5fa, fog: 0x93c5fd, sunColor: 0xfff8eb, sunInt: 2.35, hemiInt: 0.92, sunPos: [110, 185, 85] },
      sunset: { sky: 0xea580c, fog: 0x9a3412, sunColor: 0xf97316, sunInt: 1.75, hemiInt: 0.62, sunPos: [-160, 42, -70] },
      night: { sky: 0x060b18, fog: 0x0b1326, sunColor: 0x60a5fa, sunInt: 0.42, hemiInt: 0.35, sunPos: [-90, 140, -100] },
    };

    const tp = timePresets[this.timeOfDay];
    const sky = new THREE.Color(tp.sky);
    const fogCol = new THREE.Color(tp.fog);
    let sunInt = tp.sunInt;
    let fogDensity = 0.00085;

    if (this.weather === 'cloudy') {
      sky.lerp(new THREE.Color(0x64748b), 0.5);
      fogCol.lerp(new THREE.Color(0x64748b), 0.5);
      sunInt *= 0.68;
      fogDensity = 0.0014;
    } else if (this.weather === 'rain') {
      sky.lerp(new THREE.Color(0x334155), 0.65);
      fogCol.lerp(new THREE.Color(0x475569), 0.65);
      sunInt *= 0.52;
      fogDensity = 0.0022;
    } else if (this.weather === 'heavy_rain' || this.weather === 'storm') {
      sky.lerp(new THREE.Color(0x1e293b), 0.8);
      fogCol.lerp(new THREE.Color(0x1e293b), 0.8);
      sunInt *= 0.35;
      fogDensity = 0.0032;
    } else if (this.weather === 'fog') {
      sky.lerp(new THREE.Color(0xcbd5e1), 0.72);
      fogCol.lerp(new THREE.Color(0xcbd5e1), 0.78);
      sunInt *= 0.55;
      fogDensity = 0.0052;
    } else if (this.weather === 'snow') {
      sky.lerp(new THREE.Color(0xdbeafe), 0.6);
      fogCol.lerp(new THREE.Color(0xe2e8f0), 0.65);
      sunInt *= 0.72;
      fogDensity = 0.0028;
    } else if (this.weather === 'dust') {
      sky.lerp(new THREE.Color(0xd97706), 0.55);
      fogCol.lerp(new THREE.Color(0xb45309), 0.65);
      sunInt *= 0.75;
      fogDensity = 0.0038;
    }

    this.skyColor.copy(sky);
    this.scene.background = sky;
    this.scene.fog = new THREE.FogExp2(fogCol.getHex(), fogDensity);

    this.sunLight.color.setHex(tp.sunColor);
    this.sunLight.intensity = sunInt;
    this.sunDirection.set(...tp.sunPos).normalize();
    this.hemiLight.intensity = tp.hemiInt;
    this.hemiLight.color.copy(sky);

    if (this.particleSystem) {
      const mat = this.particleSystem.material as THREE.PointsMaterial;
      const show =
        this.weather === 'rain' ||
        this.weather === 'heavy_rain' ||
        this.weather === 'storm' ||
        this.weather === 'snow' ||
        this.weather === 'dust';
      this.particleSystem.visible = show;
      if (this.weather === 'snow') {
        mat.color.setHex(0xffffff);
        mat.size = 0.55;
        mat.opacity = 0.88;
      } else if (this.weather === 'dust') {
        mat.color.setHex(0xd97706);
        mat.size = 0.75;
        mat.opacity = 0.45;
      } else {
        mat.color.setHex(0xbae6fd);
        mat.size = this.weather === 'rain' ? 0.3 : 0.44;
        mat.opacity = 0.7;
      }
    }
  }

  public update(dt: number, anchorPos: THREE.Vector3): void {
    // Keep shadow frustum anchored around player vehicle
    this.sunLight.position.copy(anchorPos).addScaledVector(this.sunDirection, 160);
    this.sunLight.target.position.copy(anchorPos);
    this.sunLight.target.updateMatrixWorld();

    // Storm lightning flashes
    if (this.weather === 'storm') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 4.5 + Math.random() * 8.5;
        this.flashIntensity = 4.2;
      }
      if (this.flashIntensity > 0) {
        this.flashIntensity = Math.max(0, this.flashIntensity - dt * 16);
        this.ambientLight.intensity = 0.25 + this.flashIntensity;
      }
    } else {
      this.ambientLight.intensity = 0.25;
    }

    // Animate weather particles around camera/player
    if (this.particleSystem && this.particleSystem.visible) {
      this.particleSystem.position.set(anchorPos.x, anchorPos.y, anchorPos.z);
      const pos = this.particleSystem.geometry.attributes.position as THREE.BufferAttribute;
      const fallSpeed =
        this.weather === 'snow' ? 4.5 : this.weather === 'dust' ? 1.8 : this.weather === 'rain' ? 28 : 42;
      const windX = this.weather === 'dust' ? 18 : this.weather === 'storm' ? 9 : 2.5;

      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i) + windX * dt;
        let y = pos.getY(i) - fallSpeed * dt;
        if (y < -4) y = 40;
        if (x > 45) x = -45;
        pos.setXY(i, x, y);
      }
      pos.needsUpdate = true;
    }
  }

  public dispose(): void {
    if (this.particleSystem) {
      this.particleSystem.geometry.dispose();
      (this.particleSystem.material as THREE.Material).dispose();
    }
  }
}
