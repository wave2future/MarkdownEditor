# Welcome to Bo Markdown

Switch to **Edit** to see how this page is written. Change a line, then open **Preview** to see the result. This copy is yours to keep.

## A notebook for the night sky

Tonight’s target is *Jupiter*. Pack the **binoculars**, a ~~bright~~ red flashlight and a pencil. Save your notes as `jupiter.md`.

> Give your eyes twenty minutes to adjust to the dark.
>
> Even a little stray light can hide a faint star.

### Before you leave

- [x] Check the weather
- [ ] Charge the camera
- [ ] Pack a warm layer

### At the lookout

1. Find a clear view of the horizon.
2. Record what you see.
   - Sketch the brightest objects.
   - Note the time and direction.
3. Compare your notes with [NASA’s skywatching guide](https://science.nasa.gov/skywatching/).

---

## Observation log

| Object | Direction | Magnification |
| :----- | :-------: | ------------: |
| Moon | South | 8× |
| Jupiter | East | 40× |

## A little math

A telescope’s magnification is $M = F / f$. With an 800 mm telescope and a 20 mm eyepiece:

$$
M = \frac{800}{20} = 40
$$

## Code

```javascript
function magnification(telescope, eyepiece) {
  return telescope / eyepiece;
}

console.log(magnification(800, 20)); // 40
```

## Images

Use a description inside square brackets and the image path in parentheses.

![Jupiter and its moons](https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/1/150260main_image_feature_592_ys_full.jpg)

*Jupiter and its four largest moons. [Image credit: NASA](https://science.nasa.gov/resource/family-portrait-of-the-jovian-system/).*

## Diagrams

Bo Markdown turns this Mermaid block into a diagram.

```mermaid
flowchart TD
  A[Plan] --> B[Observe] --> C[Sketch] --> D[Review]
```

## Your turn

Replace this sentence with the first thing you noticed tonight.
