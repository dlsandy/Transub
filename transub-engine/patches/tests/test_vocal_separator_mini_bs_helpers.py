# -*- coding: utf-8 -*-
"""Smoke tests for Mini-BS OOM helper logic (no GPU / no Hub weights)."""
from __future__ import annotations

import os
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


class MiniBsHelperTests(unittest.TestCase):
    def test_wave_tile_slices_short_audio(self):
        from transub_engine.audio.vocal_separator_backends import _mini_bs_wave_tile_slices

        self.assertEqual(_mini_bs_wave_tile_slices(80_000, 600.0), [(0, 80_000)])

    def test_wave_tile_slices_long_audio(self):
        from transub_engine.audio.vocal_separator_backends import _MINI_BS_SR, _mini_bs_wave_tile_slices

        total = _MINI_BS_SR * 60 * 30
        spans = _mini_bs_wave_tile_slices(total, 8 * 60)
        self.assertGreaterEqual(len(spans), 3)
        self.assertEqual(spans[0][0], 0)
        self.assertEqual(spans[-1][1], total)

    def test_auto_gpu_tile_short_clip_untiled(self):
        from transub_engine.audio.vocal_separator_backends import _MINI_BS_SR, _mini_bs_auto_gpu_tile_sec

        short = _MINI_BS_SR * 60 * 2
        with mock.patch(
            "transub_engine.audio.vocal_separator_backends._mini_bs_is_low_vram_gpu", return_value=True
        ):
            self.assertIsNone(_mini_bs_auto_gpu_tile_sec(short))

    def test_auto_gpu_tile_low_vram_defaults_small(self):
        from transub_engine.audio.vocal_separator_backends import _MINI_BS_SR, _mini_bs_auto_gpu_tile_sec

        ten_min = _MINI_BS_SR * 60 * 10
        with mock.patch(
            "transub_engine.audio.vocal_separator_backends._mini_bs_is_low_vram_gpu", return_value=True
        ):
            tile = _mini_bs_auto_gpu_tile_sec(ten_min)
        self.assertIsNotNone(tile)
        self.assertLessEqual(tile, 90.0)
        self.assertGreaterEqual(tile, 60.0)

    def test_auto_gpu_tile_high_vram_long_clip(self):
        from transub_engine.audio.vocal_separator_backends import _MINI_BS_SR, _mini_bs_auto_gpu_tile_sec

        long_clip = _MINI_BS_SR * 60 * 30
        with mock.patch(
            "transub_engine.audio.vocal_separator_backends._mini_bs_is_low_vram_gpu", return_value=False
        ):
            tile = _mini_bs_auto_gpu_tile_sec(long_clip)
        self.assertIsNotNone(tile)
        self.assertLessEqual(tile, 8 * 60)

    def test_build_cuda_oom_tries_low_vram_no_batch_two(self):
        from transub_engine.audio.vocal_separator_backends import (
            _MINI_BS_GPU_TILE_SEC_LADDER_LOW,
            _MINI_BS_SR,
            _mini_bs_build_cuda_oom_tries,
        )

        time_len = _MINI_BS_SR * 60 * 12
        with mock.patch(
            "transub_engine.audio.vocal_separator_backends._mini_bs_is_low_vram_gpu", return_value=True
        ):
            tries = _mini_bs_build_cuda_oom_tries(time_len, _MINI_BS_SR * 8)
        batches = {int(t["batch_size"]) for t in tries}
        self.assertNotIn(2, batches)
        self.assertTrue(any(t.get("tile_sec") == 60.0 for t in tries))
        self.assertIsNone(tries[0].get("chunk_size"))
        self.assertLessEqual(float(tries[0]["tile_sec"]), 90.0)
        self.assertGreaterEqual(float(tries[0]["tile_sec"]), 60.0)
        ladder_tiles = {float(t["tile_sec"]) for t in tries if t.get("tile_sec") is not None}
        for expected in _MINI_BS_GPU_TILE_SEC_LADDER_LOW:
            self.assertIn(float(expected), ladder_tiles)

    def test_outer_chunk_cap_env(self):
        from transub_engine.audio import vocal_separator_backends as vsb

        with mock.patch.dict(os.environ, {"TRANSUB_MINI_BS_CHUNK_MINUTES": "12"}):
            self.assertEqual(vsb.mini_bs_outer_chunk_cap_minutes(), 12)

    def test_is_cuda_oom(self):
        from transub_engine.audio.vocal_separator_backends import _is_cuda_oom

        self.assertTrue(_is_cuda_oom(RuntimeError("CUDA out of memory. Tried to allocate 434.00 MiB")))
        self.assertFalse(_is_cuda_oom(RuntimeError("device-side assert")))

    def test_format_tile_retry_detail(self):
        from transub_engine.audio.vocal_separator_backends import _mini_bs_format_tile_retry_detail

        self.assertIn("分", _mini_bs_format_tile_retry_detail(240.0))
        self.assertIn("秒", _mini_bs_format_tile_retry_detail(75.0))

    def test_smaller_hub_chain_from_v25(self):
        from transub_engine.audio.vocal_separator_backends import (
            MINI_BS_HF_ID,
            _MINI_BS_SMALL_HUB_FALLBACK,
            _mini_bs_smaller_hub_chain,
        )

        chain = _mini_bs_smaller_hub_chain(MINI_BS_HF_ID)
        self.assertIn(_MINI_BS_SMALL_HUB_FALLBACK, chain)
        self.assertNotIn(MINI_BS_HF_ID, chain)

    def test_cpu_fallback_tile_long_mix(self):
        from transub_engine.audio.vocal_separator_backends import (
            _MINI_BS_SR,
            _mini_bs_cpu_fallback_tile_sec,
        )

        ten_min = _MINI_BS_SR * 60 * 10
        with mock.patch(
            "transub_engine.audio.vocal_separator_backends._mini_bs_is_low_vram_gpu", return_value=True
        ):
            tile = _mini_bs_cpu_fallback_tile_sec(ten_min)
        self.assertLessEqual(tile, 45.0)

    def test_fp16_disabled_unless_opt_in(self):
        from transub_engine.audio.vocal_separator_backends import _mini_bs_fp16_enabled

        with mock.patch.dict(os.environ, {}, clear=True):
            self.assertFalse(_mini_bs_fp16_enabled())
        with mock.patch.dict(os.environ, {"TRANSUB_MINI_BS_FP16": "0"}):
            self.assertFalse(_mini_bs_fp16_enabled())
        with mock.patch.dict(os.environ, {"TRANSUB_MINI_BS_FP16": "1"}):
            self.assertTrue(_mini_bs_fp16_enabled())

    def test_ensure_pretrained_compat_sets_tied_keys(self):
        from transub_engine.audio.vocal_separator_backends import _mini_bs_ensure_pretrained_compat

        class _BareRoFormer:
            pass

        model = _BareRoFormer()
        _mini_bs_ensure_pretrained_compat(model)
        self.assertTrue(hasattr(model, "all_tied_weights_keys"))
        self.assertEqual(len(model.all_tied_weights_keys), 0)
        model.all_tied_weights_keys = {"a": "b"}
        self.assertEqual(model.all_tied_weights_keys, {"a": "b"})

    def test_low_vram_start_hub_prefers_18m(self):
        from transub_engine.audio.vocal_separator_backends import (
            MINI_BS_HF_ID,
            _MINI_BS_MID_HUB_FALLBACK,
            _mini_bs_low_vram_start_hub,
        )

        with mock.patch(
            "transub_engine.audio.vocal_separator_backends._mini_bs_is_low_vram_gpu", return_value=True
        ):
            hub, down = _mini_bs_low_vram_start_hub(MINI_BS_HF_ID)
        self.assertTrue(down)
        self.assertEqual(hub, _MINI_BS_MID_HUB_FALLBACK)

    def test_low_vram_start_hub_respects_8m_env(self):
        from transub_engine.audio.vocal_separator_backends import (
            MINI_BS_HF_ID,
            _MINI_BS_SMALL_HUB_FALLBACK,
            _mini_bs_low_vram_start_hub,
        )

        with mock.patch(
            "transub_engine.audio.vocal_separator_backends._mini_bs_is_low_vram_gpu", return_value=True
        ), mock.patch.dict(os.environ, {"TRANSUB_MINI_BS_PREFER_SMALL": "8m"}):
            hub, down = _mini_bs_low_vram_start_hub(MINI_BS_HF_ID)
        self.assertTrue(down)
        self.assertEqual(hub, _MINI_BS_SMALL_HUB_FALLBACK)

    def test_clamp_separate_triple_shrunk_chunk_scales_gap(self):
        from transub_engine.audio.vocal_separator_backends import (
            _MINI_BS_GAP_DEFAULT,
            _MINI_BS_SR,
            _mini_bs_clamp_separate_triple,
            _mini_bs_safe_chunk_floor,
        )

        class _Cfg:
            stft_win_length = 2048
            stft_hop_length = 512

        class _Model:
            config = _Cfg()

        floor = _mini_bs_safe_chunk_floor(_Model())
        chunk, overlap, gap = _mini_bs_clamp_separate_triple(
            _Model(), chunk_size=_MINI_BS_SR * 2, overlap_size=_MINI_BS_SR
        )
        self.assertGreaterEqual(chunk, floor)
        self.assertLess(overlap, chunk)
        self.assertLessEqual(gap, _MINI_BS_GAP_DEFAULT)
        self.assertGreater(chunk, 2 * gap)

    def test_ensure_stft_window_repairs_garbage_buffer(self):
        import torch
        from torch import nn

        from transub_engine.audio.vocal_separator_backends import (
            _mini_bs_ensure_stft_window,
            _mini_bs_stft_window_is_valid,
        )

        class _Cfg:
            stft_win_length = 2048

        class _Model(nn.Module):
            def __init__(self):
                super().__init__()
                self.config = _Cfg()
                self.register_buffer("stft_window", torch.zeros(2048), persistent=False)

        model = _Model()
        self.assertFalse(_mini_bs_stft_window_is_valid(model))
        _mini_bs_ensure_stft_window(model)
        self.assertTrue(_mini_bs_stft_window_is_valid(model))

    def test_infer_chunk_sizes_respects_safe_floor(self):
        from transub_engine.audio.vocal_separator_backends import (
            _MINI_BS_SR,
            _mini_bs_infer_chunk_sizes,
            _mini_bs_safe_chunk_floor,
        )

        class _Cfg:
            stft_win_length = 2048
            stft_hop_length = 512

        class _Model:
            config = _Cfg()

        base = _MINI_BS_SR * 8
        floor = _mini_bs_safe_chunk_floor(_Model())
        _, quarter = _mini_bs_infer_chunk_sizes(base, _Model())
        self.assertGreaterEqual(quarter, floor)
        self.assertGreater(quarter, _MINI_BS_SR * 2)


if __name__ == "__main__":
    unittest.main()