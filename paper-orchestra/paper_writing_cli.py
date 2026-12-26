# Copyright 2026 Google LLC
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     https://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

import argparse
import sys
import os
import shutil
import tempfile
from contextlib import contextmanager
from datetime import date, datetime
from pathlib import Path


def _mask_api_keys_in_output():
    """Masks API keys in everything the run prints (tracebacks included). Never raises."""
    try:
        from utils.providers import install_output_redaction

        install_output_redaction()
    except Exception as e:
        print(f"Warning: could not enable API key masking for the log ({type(e).__name__}); continuing.")


def _default_research_cutoff(today):
    next_month = date(today.year + (today.month == 12), today.month % 12 + 1, 1)
    return next_month.strftime("%Y-%m")


def _parse_bool(value):
    normalized = value.strip().lower()
    if normalized in {"true", "1", "yes", "on"}:
        return True
    if normalized in {"false", "0", "no", "off"}:
        return False
    raise argparse.ArgumentTypeError("expected true or false")


def _validate_inputs(args, parser):
    source = Path(args.raw_materials_dir).expanduser().resolve()
    template = Path(args.latex_template_dir).expanduser().resolve()
    if not source.is_dir():
        parser.error(f"Raw materials directory does not exist: {source}")
    if not template.is_dir():
        parser.error(f"LaTeX template directory does not exist: {template}")
    for filename in (args.idea_filename, args.experimental_log_filename):
        local_name = Path(filename)
        input_path = (source / local_name).resolve()
        if (
            local_name.is_absolute()
            or ".." in local_name.parts
            or not input_path.is_relative_to(source)
            or not input_path.is_file()
        ):
            parser.error(f"Required input must be a file inside {source}: {filename}")
    for filename in ("template.tex", "guidelines.md"):
        if not (template / filename).is_file():
            parser.error(f"LaTeX template file is missing: {template / filename}")

    output = Path(args.output_dir).expanduser().resolve() if args.output_dir else None
    if args.resume and (output is None or not output.is_dir()):
        parser.error("--resume requires --output_dir pointing to an existing run directory")
    if output is None:
        working_dir = Path.cwd().resolve()
        if working_dir.is_relative_to(source) or working_dir.is_relative_to(template):
            parser.error("Specify --output_dir outside the input and template directories")
    else:
        if output.exists() and not output.is_dir():
            parser.error(f"Output path must be a directory: {output}")
        snapshot = (output / "raw_materials").resolve()
        if source != snapshot and (output.is_relative_to(source) or source.is_relative_to(snapshot)):
            parser.error("Choose an output directory outside the raw materials being copied")
        if output.is_relative_to(template) or template.is_relative_to(output / "latex_writeup"):
            parser.error("Choose an output directory separate from the template")
    return source, template, output


@contextmanager
def _lock_output(output):
    """Allow one CLI process to update an output directory at a time."""
    with (output / ".pipeline.lock").open("a+b") as lock:
        try:
            if os.name == "nt":
                import msvcrt
                lock.seek(0)
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            raise RuntimeError(f"Could not acquire the pipeline lock for {output}: {exc}") from exc
        yield  # Closing the handle also releases the lock after an interruption.


def _snapshot_materials(source, output):
    destination = output / "raw_materials"
    if destination.resolve() == source:
        return
    temp = Path(tempfile.mkdtemp(prefix=".materials-", dir=output))
    pending = temp / "pending"
    backup = temp / "previous"
    published = False
    try:
        shutil.copytree(source, pending)
        if destination.exists() or destination.is_symlink():
            destination.replace(backup)
        try:
            pending.replace(destination)
        except OSError:
            if backup.exists() or backup.is_symlink():
                backup.replace(destination)
            raise
        published = True
    finally:
        if published or not (backup.exists() or backup.is_symlink()):
            shutil.rmtree(temp, ignore_errors=True)



def main():
    parser = argparse.ArgumentParser(
        description="CLI for generating a single paper from the Paper Orchestra pipeline."
    )

    parser.add_argument(
        "--raw_materials_dir",
        required=True,
        help="Directory containing the raw materials (e.g. idea and experimental log).",
    )
    parser.add_argument(
        "--output_dir",
        default=None,
        help="Directory to output the generated paper. If not specified, an automatic folder is created.",
    )
    parser.add_argument(
        "--latex_template_dir",
        required=True,
        help="Directory containing the LaTeX template (e.g. templates/cvpr2025, templates/iclr2025, or a journal template such as templates/journal-acs-jctc-jpc-jcim).",
    )
    parser.add_argument(
        "--idea_filename",
        default="idea_sparse.md",
        help="Filename of the idea document within raw_materials. Default: idea_sparse.md",
    )
    parser.add_argument(
        "--experimental_log_filename",
        default="experimental_log.md",
        help="Filename of the experimental log within raw_materials. Default: experimental_log.md",
    )
    parser.add_argument(
        "--writer_model_name",
        default="auto",
        help="LLM for writer and literature agents (default: auto).",
    )
    parser.add_argument(
        "--reflection_model_name",
        default="auto",
        help="LLM for reflection agents (default: auto).",
    )
    parser.add_argument(
        "--research_cutoff",
        default=None,
        help="Exclusive literature cutoff in YYYY-MM. Defaults to next month so current-month publications are included.",
    )
    parser.add_argument(
        "--use_plotting",
        nargs="?",
        const=True,
        type=_parse_bool,
        default=False,
        help="Enable plotting agent workflow to generate figures from code.",
    )
    parser.add_argument(
        "--plotting_model_name",
        default="auto",
        help="LLM for the plotting agent (default: auto).",
    )
    parser.add_argument(
        "--image_model_name",
        default="gemini-3-pro-image",
        help="Vision model if required by plotting agent.",
    )
    parser.add_argument(
        "--plotting_max_critic_rounds",
        type=int,
        default=3,
        help="Maximum rounds of self-correction in the plotting agent.",
    )
    parser.add_argument(
        "--resume",
        action="store_true",
        default=False,
        help="Resume from the latest completed pipeline stage inside --output_dir.",
    )

    parser.add_argument(
        "--check-inputs",
        action="store_true",
        help="Validate the raw materials, template and output paths without calling a model or writing files.",
    )

    args = parser.parse_args()

    if args.research_cutoff is None:
        args.research_cutoff = _default_research_cutoff(date.today())

    try:
        date.fromisoformat(args.research_cutoff + "-01")
    except ValueError:
        parser.error("--research_cutoff must be a valid YYYY-MM date")
    if args.plotting_max_critic_rounds < 0:
        parser.error("--plotting_max_critic_rounds must be nonnegative")

    source, template, output = _validate_inputs(args, parser)
    if args.check_inputs:
        print(f"Raw materials: {source}")
        print(f"LaTeX template: {template}")
        print(f"Research cutoff: {args.research_cutoff}")
        print("Input checks passed.")
        return 0

    _mask_api_keys_in_output()
    from utils.llm_backend_utils import (
        credential_problems,
        describe_auto_routing,
        literature_search_backend,
        resolve_image_model,
        has_any_llm_credentials,
    )

    requested_models = [args.writer_model_name, args.reflection_model_name]
    if args.use_plotting:
        requested_models.append(args.plotting_model_name)
    only_auto = all(str(m).strip().lower() in ("", "auto") for m in requested_models)
    if only_auto and not has_any_llm_credentials():
        print(
            "Error: No LLM API credentials found. Set any provider key in .env "
            "(e.g. OPENAI_API_KEY, ANTHROPIC_API_KEY, GEMINI_API_KEY, DEEPSEEK_API_KEY, DASHSCOPE_API_KEY, "
            "MOONSHOT_API_KEY, ZHIPU_API_KEY, OPENROUTER_API_KEY ...) or declare one in providers.json."
        )
        sys.exit(1)
    # Fail now with a clear message instead of on the first LLM call. Explicit
    # local models (e.g. ollama:qwen2.5:14b) need no key and pass this check.
    problems = credential_problems(requested_models)
    if problems:
        for problem in problems:
            print(f"Error: {problem}")
        sys.exit(1)

    if not (shutil.which("pdflatex") or shutil.which("xelatex")):
        print("Warning: LaTeX was not found (no pdflatex on PATH). The manuscript can be written but not turned into "
              "a PDF, so the run will fail at the end; install TeX Live, MacTeX or MiKTeX first.")

    if any(
        str(m).strip().lower() in ("", "auto")
        for m in requested_models
    ):
        print("[Auto Model Routing] Active per-task assignments:")
        for task_name, resolved_model in describe_auto_routing().items():
            print(f"  - {task_name}: {resolved_model}")
        search_backend, search_model = literature_search_backend()
        print(f"  - literature_search: {search_backend + ' web search (' + search_model + ')' if search_model else 'off (scholarly APIs)'}")
        if args.use_plotting and str(args.image_model_name).strip().lower() == "auto":
            print(f"  - image: {resolve_image_model('auto') or 'none (Matplotlib code)'}")

    if output is None:
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        output = Path(tempfile.mkdtemp(prefix=f"paper_output_{timestamp}_", dir=Path.cwd()))
    else:
        output.mkdir(parents=True, exist_ok=True)

    try:
        with _lock_output(output):
            _snapshot_materials(source, output)
            return 0 if _run_pipeline(args, source, template, output) else 1
    except (OSError, RuntimeError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1


def _run_pipeline(args, source, template, output):
    base_dir = str(output)
    if not args.use_plotting:
        has_figures = False
        figures_dir = os.path.join(source, "figures")
        if os.path.exists(figures_dir):
            for f in os.listdir(figures_dir):
                if f.lower().endswith((".pdf", ".png", ".jpg", ".jpeg")):
                    has_figures = True
                    break

        if not has_figures:
            print("\n" + "=" * 80)
            print(
                f"⚠️ WARNING: No figures (.pdf, .png, .jpg) detected in the {figures_dir} directory."
            )
            print(
                "Since you are running WITHOUT plotting, we are using the provided materials directly."
            )
            print(
                f"Please make sure you provide all necessary figures inside {figures_dir}."
            )
            print("If figures are missing, compilation may fail.")
            print(
                f"If you don't have figures, you can use the plotting agent to generate them by running with --use_plotting."
            )
            print("=" * 80 + "\n")

    if args.use_plotting:
        from methods.paper_writer_with_plotting import write_single_paper

        mode_note = "RESUMING" if args.resume else "Starting"
        print(f"🚀 {mode_note} Paper Generation (WITH PLOTTING) in {base_dir}")
        return write_single_paper(
            base_dir=base_dir,
            latex_template_dir=str(template),
            idea_filename=args.idea_filename,
            experimental_log_filename=args.experimental_log_filename,
            writer_model_name=args.writer_model_name,
            reflection_model_name=args.reflection_model_name,
            plotting_model_name=args.plotting_model_name,
            image_model_name=args.image_model_name,
            research_cutoff=args.research_cutoff,
            plotting_max_critic_rounds=args.plotting_max_critic_rounds,
            resume=args.resume,
        )
    else:
        from methods.paper_writer import write_single_paper

        provided_figures_dir = os.path.join(source, "figures")
        mode_note = "RESUMING" if args.resume else "Starting"
        print(
            f"🚀 {mode_note} Paper Generation (WITHOUT PLOTTING), with figures stored in {provided_figures_dir}"
        )
        return write_single_paper(
            base_dir=base_dir,
            latex_template_dir=str(template),
            idea_filename=args.idea_filename,
            experimental_log_filename=args.experimental_log_filename,
            writer_model_name=args.writer_model_name,
            reflection_model_name=args.reflection_model_name,
            research_cutoff=args.research_cutoff,
            resume=args.resume,
        )


if __name__ == "__main__":
    sys.exit(main())
