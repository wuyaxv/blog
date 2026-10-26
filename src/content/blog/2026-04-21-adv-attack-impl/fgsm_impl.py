from pathlib import Path

import matplotlib.pyplot as plt

plt.rcParams["svg.fonttype"] = "path"
import torch
import torch.nn as nn
import torch.nn.functional as F
import tqdm
from torchvision import datasets, transforms


epsilons = [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3]
pretrained_model = "mnist/mnist_cnn.pt"
dataset_root = "./data"
results_dir = Path("results")
mnist_mean = 0.1307
mnist_std = 0.3081
batch_size = 64
examples_per_epsilon = 5


class LeNet(nn.Module):
    def __init__(self):
        super().__init__()
        self.conv1 = nn.Conv2d(1, 32, 3, 1)
        self.conv2 = nn.Conv2d(32, 64, 3, 1)
        self.dropout1 = nn.Dropout(0.25)
        self.dropout2 = nn.Dropout(0.5)
        self.fc1 = nn.Linear(9216, 128)
        self.fc2 = nn.Linear(128, 10)

    def forward(self, x):
        x = self.conv1(x)
        x = F.relu(x)
        x = self.conv2(x)
        x = F.relu(x)
        x = F.max_pool2d(x, 2)
        x = self.dropout1(x)
        x = torch.flatten(x, 1)
        x = self.fc1(x)
        x = F.relu(x)
        x = self.dropout2(x)
        x = self.fc2(x)
        return F.log_softmax(x, dim=1)


def denormalize(images):
    mean = torch.tensor([mnist_mean], device=images.device)
    std = torch.tensor([mnist_std], device=images.device)
    mean = mean.view(1, -1, 1, 1)
    std = std.view(1, -1, 1, 1)
    return images * std + mean


def normalize(images):
    mean = torch.tensor([mnist_mean], device=images.device)
    std = torch.tensor([mnist_std], device=images.device)
    mean = mean.view(1, -1, 1, 1)
    std = std.view(1, -1, 1, 1)
    return (images - mean) / std


def fgsm_attack(images, epsilon, data_grad):
    perturbed_images = images + epsilon * data_grad.sign()
    return torch.clamp(perturbed_images, 0, 1)


def evaluate_fgsm(model, test_loader, device):
    total = 0
    clean_correct = 0
    adversarial_correct = {epsilon: 0 for epsilon in epsilons}
    attack_successes = {epsilon: 0 for epsilon in epsilons}
    examples = {epsilon: [] for epsilon in epsilons}

    progress = tqdm.tqdm(test_loader, desc="Evaluating FGSM")

    for data, target in progress:
        data = data.to(device)
        target = target.to(device)
        data.requires_grad_(True)

        clean_output = model(data)
        clean_pred = clean_output.argmax(dim=1)
        clean_match = clean_pred.eq(target)

        model.zero_grad(set_to_none=True)
        loss = F.nll_loss(clean_output, target)
        loss.backward()
        data_grad = data.grad
        raw_images = denormalize(data)

        total += target.numel()
        clean_correct += clean_match.sum().item()

        for epsilon in epsilons:
            if epsilon == 0:
                adversarial_images = raw_images.detach()
                adversarial_pred = clean_pred
            else:
                adversarial_images = fgsm_attack(
                    raw_images,
                    epsilon,
                    data_grad,
                )
                with torch.no_grad():
                    adversarial_output = model(normalize(adversarial_images))
                adversarial_pred = adversarial_output.argmax(dim=1)

            adversarial_match = adversarial_pred.eq(target)
            adversarial_correct[epsilon] += adversarial_match.sum().item()
            attack_successes[epsilon] += (
                clean_match & ~adversarial_match
            ).sum().item()

            missing_examples = examples_per_epsilon - len(examples[epsilon])
            if missing_examples > 0:
                count = min(missing_examples, data.size(0))
                for index in range(count):
                    examples[epsilon].append({
                        "image": adversarial_images[index].detach().cpu(),
                        "true_label": target[index].item(),
                        "clean_pred": clean_pred[index].item(),
                        "adversarial_pred": adversarial_pred[index].item(),
                    })

    clean_accuracy = clean_correct / total
    adversarial_accuracies = [
        adversarial_correct[epsilon] / total
        for epsilon in epsilons
    ]
    attack_success_rates = [
        attack_successes[epsilon] / clean_correct if clean_correct else 0.0
        for epsilon in epsilons
    ]

    return clean_accuracy, adversarial_accuracies, attack_success_rates, examples


THEMES = {
    "light": {
        "text": "#000000",
        "line": "#9ca3af",
        "grid": "#9ca3af",
    },
    "dark": {
        "text": "#ffffff",
        "line": "#9ca3af",
        "grid": "#6b7280",
    },
}


def make_transparent_figure(figure):
    figure.patch.set_facecolor("none")
    figure.patch.set_alpha(0)


def style_text(text, theme):
    text.set_color(theme["text"])


def style_metric_axis(axis, theme):
    axis.patch.set_facecolor("none")
    axis.patch.set_alpha(0)
    axis.set_facecolor("none")
    axis.tick_params(colors=theme["text"])

    for spine in axis.spines.values():
        spine.set_color(theme["line"])

    for text in (
        [axis.title, axis.xaxis.label, axis.yaxis.label]
        + axis.get_xticklabels()
        + axis.get_yticklabels()
    ):
        style_text(text, theme)


def style_metric_legend(legend, theme):
    legend.get_frame().set_facecolor("none")
    legend.get_frame().set_edgecolor("none")
    legend.get_frame().set_alpha(0)
    for text in legend.get_texts():
        style_text(text, theme)


def save_figure(figure, output_path):
    figure.savefig(output_path, dpi=200, transparent=True)
    plt.close(figure)


def plot_accuracy(
    clean_accuracy,
    adversarial_accuracies,
    output_path,
    theme_name,
):
    theme = THEMES[theme_name]
    figure, axis = plt.subplots(figsize=(8, 5))
    make_transparent_figure(figure)
    style_metric_axis(axis, theme)

    axis.plot(
        epsilons,
        adversarial_accuracies,
        marker="o",
        color="tab:blue",
        label="Adversarial Accuracy",
    )
    axis.axhline(
        clean_accuracy,
        linestyle="--",
        color=theme["text"],
        label="Clean Accuracy",
    )

    axis.set_xlabel("Epsilon")
    axis.set_ylabel("Accuracy")
    axis.set_title("FGSM on LeNet (MNIST): Accuracy")
    axis.set_ylim(-0.02, 1.02)
    axis.grid(True, color=theme["grid"], alpha=0.5)
    style_metric_legend(axis.legend(), theme)
    figure.tight_layout()
    save_figure(figure, output_path)


def plot_asr(attack_success_rates, output_path, theme_name):
    theme = THEMES[theme_name]
    figure, axis = plt.subplots(figsize=(8, 5))
    make_transparent_figure(figure)
    style_metric_axis(axis, theme)

    axis.plot(
        epsilons,
        attack_success_rates,
        marker="o",
        color="tab:red",
        label="ASR",
    )

    axis.set_xlabel("Epsilon")
    axis.set_ylabel("Attack Success Rate")
    axis.set_title("FGSM on LeNet (MNIST): ASR")
    axis.set_ylim(-0.02, 1.02)
    axis.grid(True, color=theme["grid"], alpha=0.5)
    style_metric_legend(axis.legend(), theme)
    figure.tight_layout()
    save_figure(figure, output_path)


def plot_examples(examples, output_path, theme_name):
    theme = THEMES[theme_name]
    figure, axes = plt.subplots(
        examples_per_epsilon,
        len(epsilons),
        figsize=(2.5 * len(epsilons), 3.2 * examples_per_epsilon),
    )
    make_transparent_figure(figure)

    for axis in axes.flat:
        axis.patch.set_facecolor("none")
        axis.patch.set_alpha(0)
        axis.set_facecolor("none")
        axis.set_xticks([])
        axis.set_yticks([])
        for spine in axis.spines.values():
            spine.set_visible(False)

    for column, epsilon in enumerate(epsilons):
        style_text(
            axes[0, column].set_title(f"epsilon = {epsilon:.2f}"),
            theme,
        )

        for row, sample in enumerate(examples[epsilon]):
            axis = axes[row, column]
            axis.imshow(sample["image"].squeeze().numpy(), cmap="gray")

            clean_status = (
                "ok"
                if sample["clean_pred"] == sample["true_label"]
                else "wrong"
            )
            adversarial_status = (
                "ok"
                if sample["adversarial_pred"] == sample["true_label"]
                else "wrong"
            )
            style_text(
                axis.set_xlabel(
                    f"Before: {sample['clean_pred']} ({clean_status})\n"
                    f"After: {sample['adversarial_pred']} "
                    f"({adversarial_status})",
                    fontsize=9,
                ),
                theme,
            )

            if column == 0:
                style_text(
                    axis.set_ylabel(
                        f"true = {sample['true_label']}",
                        fontsize=9,
                    ),
                    theme,
                )

    style_text(
        figure.suptitle("FGSM Adversarial Examples", fontsize=16),
        theme,
    )
    figure.tight_layout()
    save_figure(figure, output_path)


def main():
    torch.manual_seed(42)
    results_dir.mkdir(parents=True, exist_ok=True)

    if torch.cuda.is_available():
        device = torch.device("cuda")
    elif torch.backends.mps.is_available():
        device = torch.device("mps")
    else:
        device = torch.device("cpu")

    print(f"Using device: {device}")

    transform = transforms.Compose([
        transforms.ToTensor(),
        transforms.Normalize((mnist_mean,), (mnist_std,)),
    ])
    test_dataset = datasets.MNIST(
        dataset_root,
        train=False,
        download=True,
        transform=transform,
    )
    test_loader = torch.utils.data.DataLoader(
        test_dataset,
        batch_size=batch_size,
        shuffle=True,
        generator=torch.Generator().manual_seed(42),
    )

    model = LeNet().to(device)
    model.load_state_dict(
        torch.load(pretrained_model, map_location=device, weights_only=True)
    )
    model.eval()

    clean_accuracy, adversarial_accuracies, attack_success_rates, examples = evaluate_fgsm(
        model,
        test_loader,
        device,
    )

    output_paths = []

    for theme_name, suffix in (("light", ""), ("dark", "-dark")):
        for ext in ("png", "svg"):
            accuracy_path = results_dir / (
                f"fgsm_mnist_accuracy{suffix}.{ext}"
            )
            asr_path = results_dir / (
                f"fgsm_mnist_asr{suffix}.{ext}"
            )
            examples_path = results_dir / (
                f"fgsm_mnist_examples{suffix}.{ext}"
            )

            plot_accuracy(
                clean_accuracy,
                adversarial_accuracies,
                accuracy_path,
                theme_name,
            )
            plot_asr(
                attack_success_rates,
                asr_path,
                theme_name,
            )
            plot_examples(
                examples,
                examples_path,
                theme_name,
            )
            output_paths.extend([
                accuracy_path,
                asr_path,
                examples_path,
            ])

    print(f"Clean Accuracy: {clean_accuracy:.4f}")
    for epsilon, accuracy, asr in zip(
        epsilons,
        adversarial_accuracies,
        attack_success_rates,
    ):
        print(
            f"epsilon={epsilon:.2f} | "
            f"Adversarial Accuracy={accuracy:.4f} | "
            f"ASR={asr:.4f}"
        )

    for output_path in output_paths:
        print(f"Saved: {output_path}")


if __name__ == "__main__":
    main()
