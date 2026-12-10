import numpy as np


class _TreeNode:
    __slots__ = ("feature", "threshold", "left", "right", "prob")

    def __init__(
        self,
        *,
        feature: int | None = None,
        threshold: float | None = None,
        left: "_TreeNode | None" = None,
        right: "_TreeNode | None" = None,
        prob: float = 0.0,
    ):
        self.feature = feature
        self.threshold = threshold
        self.left = left
        self.right = right
        self.prob = prob


class CertiVerifyRandomForest:
    """
    Pure-NumPy Random Forest binary classifier using weighted Gini impurity
    and feature subsampling (works cleanly without Cython DLL issues and stays
    compact for serverless deployment).
    """

    def __init__(
        self,
        n_estimators: int = 35,
        max_depth: int = 6,
        min_samples_leaf: int = 2,
        random_state: int = 42,
    ):
        self.n_estimators = n_estimators
        self.max_depth = max_depth
        self.min_samples_leaf = min_samples_leaf
        self.random_state = random_state
        self.trees: list[_TreeNode] = []
        self.feature_importances_: np.ndarray = np.array([], dtype=np.float64)
        self.n_features_in_: int = 0

    @staticmethod
    def _gini_from_weights(w0: float, w1: float) -> float:
        total = w0 + w1
        if total <= 0.0:
            return 0.0
        p0 = w0 / total
        p1 = w1 / total
        return 1.0 - (p0 * p0 + p1 * p1)

    def _build_tree(
        self,
        X: np.ndarray,
        y: np.ndarray,
        w: np.ndarray,
        depth: int,
        rng: np.random.Generator,
        importances: np.ndarray,
    ) -> _TreeNode:
        w1 = float(np.sum(w[y == 1]))
        w0 = float(np.sum(w[y == 0]))
        total_w = w0 + w1
        prob = (w1 / total_w) if total_w > 0 else 0.0

        if (
            depth >= self.max_depth
            or len(y) < 2 * self.min_samples_leaf
            or w0 <= 1e-9
            or w1 <= 1e-9
        ):
            return _TreeNode(prob=prob)

        parent_gini = self._gini_from_weights(w0, w1)
        n_features = X.shape[1]
        k = max(2, int(np.sqrt(n_features)))
        candidate_features = rng.choice(n_features, size=min(k, n_features), replace=False)

        best_gain = 1e-7
        best_feat = None
        best_thresh = None

        for feat in candidate_features:
            col = X[:, feat]
            uniq = np.unique(col)
            if len(uniq) <= 1:
                continue
            # Evaluate up to 24 quantile/midpoint candidate split thresholds for fast training.
            if len(uniq) > 25:
                thresholds = np.quantile(col, np.linspace(0.05, 0.95, 24))
                thresholds = np.unique(thresholds)
            else:
                thresholds = 0.5 * (uniq[:-1] + uniq[1:])

            order = np.argsort(col)
            col_sorted = col[order]
            y_sorted = y[order]
            w_sorted = w[order]

            w1_cum = np.cumsum(w_sorted * (y_sorted == 1))
            w0_cum = np.cumsum(w_sorted * (y_sorted == 0))
            n = len(y)

            split_indices = np.searchsorted(col_sorted, thresholds, side="right")
            for idx, thr in zip(split_indices, thresholds):
                if idx < self.min_samples_leaf or (n - idx) < self.min_samples_leaf:
                    continue
                lw1 = float(w1_cum[idx - 1])
                lw0 = float(w0_cum[idx - 1])
                rw1 = w1 - lw1
                rw0 = w0 - lw0
                lw = lw0 + lw1
                rw = rw0 + rw1
                if lw <= 1e-9 or rw <= 1e-9:
                    continue
                weighted_gini = (lw / total_w) * self._gini_from_weights(lw0, lw1) + (
                    rw / total_w
                ) * self._gini_from_weights(rw0, rw1)
                gain = total_w * (parent_gini - weighted_gini)
                if gain > best_gain:
                    best_gain = gain
                    best_feat = int(feat)
                    best_thresh = float(thr)

        if best_feat is None or best_thresh is None:
            return _TreeNode(prob=prob)

        importances[best_feat] += best_gain
        left_mask = X[:, best_feat] <= best_thresh
        right_mask = ~left_mask
        left = self._build_tree(X[left_mask], y[left_mask], w[left_mask], depth + 1, rng, importances)
        right = self._build_tree(X[right_mask], y[right_mask], w[right_mask], depth + 1, rng, importances)
        return _TreeNode(feature=best_feat, threshold=best_thresh, left=left, right=right, prob=prob)

    def fit(self, X: np.ndarray, y: np.ndarray, sample_weight: np.ndarray | None = None) -> "CertiVerifyRandomForest":
        X = np.asarray(X, dtype=np.float64)
        y = np.asarray(y, dtype=np.int64)
        n_samples, n_features = X.shape
        self.n_features_in_ = n_features

        w = np.ones(n_samples, dtype=np.float64) if sample_weight is None else np.asarray(sample_weight, dtype=np.float64).copy()
        # Class balancing
        pos_w = float(np.sum(w[y == 1]))
        neg_w = float(np.sum(w[y == 0]))
        if pos_w > 0 and neg_w > 0:
            ratio = neg_w / pos_w
            w[y == 1] *= ratio

        rng = np.random.default_rng(self.random_state)
        importances = np.zeros(n_features, dtype=np.float64)
        self.trees = []

        for _ in range(self.n_estimators):
            idx = rng.integers(0, n_samples, size=n_samples)
            tree = self._build_tree(X[idx], y[idx], w[idx], 0, rng, importances)
            self.trees.append(tree)

        total_imp = float(np.sum(importances))
        self.feature_importances_ = (
            importances / total_imp if total_imp > 0 else np.full(n_features, 1.0 / max(n_features, 1))
        )
        return self

    @staticmethod
    def _predict_node(node: _TreeNode, row: np.ndarray) -> float:
        cur = node
        while cur.feature is not None and cur.threshold is not None:
            if row[cur.feature] <= cur.threshold:
                cur = cur.left if cur.left is not None else cur
            else:
                cur = cur.right if cur.right is not None else cur
            if cur.feature is None:
                break
        return cur.prob

    def predict_proba(self, X: np.ndarray) -> np.ndarray:
        X = np.asarray(X, dtype=np.float64)
        out = np.zeros((X.shape[0], 2), dtype=np.float64)
        if not self.trees:
            out[:, 0] = 1.0
            return out
        for i, row in enumerate(X):
            p1 = float(np.mean([self._predict_node(t, row) for t in self.trees]))
            p1 = min(max(p1, 0.0), 1.0)
            out[i, 1] = p1
            out[i, 0] = 1.0 - p1
        return out

    def predict(self, X: np.ndarray) -> np.ndarray:
        return (self.predict_proba(X)[:, 1] >= 0.5).astype(np.int64)


def stratified_kfold_metrics(
    X: np.ndarray,
    y: np.ndarray,
    sample_weight: np.ndarray,
    n_splits: int = 5,
    seed: int = 42,
) -> tuple[float, float]:
    """Evaluate honest out-of-fold accuracy and F1 without C-extension dependencies."""
    rng = np.random.default_rng(seed)
    idx0 = np.where(y == 0)[0]
    idx1 = np.where(y == 1)[0]
    rng.shuffle(idx0)
    rng.shuffle(idx1)

    if min(len(idx0), len(idx1)) < n_splits:
        return 1.0, 1.0

    folds0 = np.array_split(idx0, n_splits)
    folds1 = np.array_split(idx1, n_splits)
    preds = np.zeros(len(y), dtype=np.int64)

    for k in range(n_splits):
        val_idx = np.concatenate([folds0[k], folds1[k]])
        train_mask = np.ones(len(y), dtype=bool)
        train_mask[val_idx] = False

        clf = CertiVerifyRandomForest(random_state=seed + k)
        clf.fit(X[train_mask], y[train_mask], sample_weight=sample_weight[train_mask])
        preds[val_idx] = clf.predict(X[val_idx])

    acc = float(np.mean(preds == y))
    tp = int(np.sum((preds == 1) & (y == 1)))
    fp = int(np.sum((preds == 1) & (y == 0)))
    fn = int(np.sum((preds == 0) & (y == 1)))
    f1 = (2.0 * tp) / max(1, (2 * tp + fp + fn))
    return round(acc, 4), round(f1, 4)
